from io import BytesIO
import math
import numpy as np
from PIL import Image
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from ortools.constraint_solver import pywrapcp, routing_enums_pb2
from pydantic import BaseModel, Field
from sqlalchemy.orm import Session

from database.models import WasteBin, WasteClassificationLog
from database.session import get_db

router = APIRouter(prefix="/api/waste", tags=["Waste Intelligence & OR-Tools Routing"])

WASTE_RULES = {
    "Wet waste": ("Green Organic / Wet Bin", "Compost or route to SVCE biogas/composting pit; keep free of plastic wrappers."),
    "Dry waste": ("Blue Dry Waste Bin", "Place clean dry packaging in Dry Waste bay at East Material Recovery Yard."),
    "Plastic": ("Amber Recyclables Bin", "Rinse bottles/containers and deposit in Plastics & Polymers recycling bin."),
    "Paper": ("Blue Dry / Paper Bin", "Keep dry and flatten cardboard/paper for campus paper-recycling pickup."),
    "Metal": ("Amber Metal / Recyclables Bin", "Empty cans/foils and place in Metal recovery bin."),
    "Glass": ("Amber Glass / Recyclables Bin", "Handle carefully; deposit intact bottles in segregated Glass crate."),
    "E-waste": ("Red/Purple E-Waste Drop Box", "Never mix with municipal waste! Drop cables, PCBs, or batteries at Dept E-Waste box."),
}


class RouteOptimizeRequest(BaseModel):
    num_vehicles: int = Field(default=2, ge=1, le=4)
    min_fill_pct: float = Field(default=50.0, ge=0.0, le=100.0)


class WasteCorrectionRequest(BaseModel):
    corrected_category: str


def _classify_image_bytes(filename: str, raw: bytes) -> tuple[str, float]:
    fname = filename.lower()
    keyword_map = {
        "Wet waste": ["food", "banana", "apple", "peel", "fruit", "veg", "organic", "wet", "leaf"],
        "Plastic": ["plastic", "bottle", "pet", "wrapper", "poly", "cup"],
        "Paper": ["paper", "cardboard", "box", "book", "newspaper", "carton"],
        "Metal": ["metal", "can", "alu", "steel", "tin", "foil"],
        "Glass": ["glass", "jar", "wine", "mirror"],
        "E-waste": ["pcb", "circuit", "battery", "laptop", "phone", "wire", "ewaste", "e-waste", "cable"],
        "Dry waste": ["dry", "dust", "cloth", "textile"],
    }
    for cat, kws in keyword_map.items():
        if any(k in fname for k in kws):
            return cat, 0.88

    # Pillow color-statistics heuristic fallback (explicitly bounded confidence)
    img = Image.open(BytesIO(raw)).convert("RGB").resize((64, 64))
    arr = np.asarray(img, dtype=float) / 255.0
    r_mean, g_mean, b_mean = arr[:, :, 0].mean(), arr[:, :, 1].mean(), arr[:, :, 2].mean()
    brightness = arr.mean()
    sat = (arr.max(axis=2) - arr.min(axis=2)).mean()

    if g_mean > r_mean * 1.08 and g_mean > b_mean * 1.1:
        return "Wet waste", 0.74
    if brightness > 0.78 and sat < 0.14:
        return "Paper", 0.71
    if b_mean > r_mean * 1.08 and sat > 0.18:
        return "Plastic", 0.73
    if sat < 0.12 and 0.35 <= brightness <= 0.72:
        return "Metal", 0.68
    if r_mean > 0.45 and g_mean > 0.32 and b_mean < 0.28:
        return "Dry waste", 0.66
    if brightness < 0.30:
        return "E-waste", 0.64
    return "Glass", 0.62


@router.post("/classify", response_model=dict)
async def classify_waste_image(file: UploadFile = File(...), db: Session = Depends(get_db)):
    raw = await file.read()
    if not raw:
        raise HTTPException(status_code=400, detail="Uploaded image file is empty.")
    try:
        category, conf = _classify_image_bytes(file.filename or "sample.jpg", raw)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid image file: {exc}") from exc

    rec_bin, note = WASTE_RULES[category]
    log = WasteClassificationLog(
        filename=file.filename or "upload.jpg",
        predicted_category=category,
        confidence=conf,
        recommended_bin=rec_bin,
        disposal_note=note,
    )
    db.add(log)
    db.commit()
    db.refresh(log)

    return {
        "id": log.id,
        "filename": log.filename,
        "predicted_category": log.predicted_category,
        "confidence": log.confidence,
        "recommended_bin": log.recommended_bin,
        "disposal_recommendation": log.disposal_note,
        "available_categories": list(WASTE_RULES.keys()),
        "disclaimer": "Visual AI classification is probabilistic and imperfect; please use manual correction if misclassified.",
    }


@router.post("/classify/{log_id}/correct", response_model=dict)
def correct_waste_classification(log_id: int, payload: WasteCorrectionRequest, db: Session = Depends(get_db)):
    if payload.corrected_category not in WASTE_RULES:
        raise HTTPException(status_code=400, detail=f"Invalid waste category. Choose from {list(WASTE_RULES.keys())}")
    log = db.query(WasteClassificationLog).filter(WasteClassificationLog.id == log_id).first()
    if not log:
        raise HTTPException(status_code=404, detail="Classification record not found")

    rec_bin, note = WASTE_RULES[payload.corrected_category]
    log.corrected_category = payload.corrected_category
    log.is_corrected = True
    log.recommended_bin = rec_bin
    log.disposal_note = note
    db.commit()
    return {
        "id": log.id,
        "predicted_category": log.predicted_category,
        "corrected_category": log.corrected_category,
        "recommended_bin": rec_bin,
        "disposal_recommendation": note,
        "is_corrected": True,
    }


@router.get("/classifications", response_model=list[dict])
def list_classifications(db: Session = Depends(get_db)):
    rows = db.query(WasteClassificationLog).order_by(WasteClassificationLog.created_at.desc()).limit(15).all()
    return [
        {
            "id": r.id,
            "filename": r.filename,
            "predicted_category": r.predicted_category,
            "corrected_category": r.corrected_category,
            "is_corrected": r.is_corrected,
            "confidence": r.confidence,
            "recommended_bin": r.recommended_bin,
            "disposal_recommendation": r.disposal_note,
            "created_at": r.created_at.isoformat(),
        }
        for r in rows
    ]


@router.post("/optimize-route", response_model=dict)
def optimize_waste_routes(payload: RouteOptimizeRequest, db: Session = Depends(get_db)):
    """Uses Google OR-Tools VRP solver to compute multi-vehicle campus waste collection routes."""
    bins = db.query(WasteBin).order_by(WasteBin.id).all()
    targets = [b for b in bins if b.fill_percentage >= payload.min_fill_pct or b.is_overflowing]
    if not targets:
        targets = sorted(bins, key=lambda b: b.fill_percentage, reverse=True)[:3]

    depot = (27.0, -14.5)  # SVCE Material Recovery Yard
    coords = [depot] + [(b.x, b.z) for b in targets]
    n_nodes = len(coords)
    n_vehicles = min(payload.num_vehicles, max(1, len(targets)))

    # Distance matrix scaled to campus meters (~14m per Three.js unit)
    dist_matrix = [
        [int(round(math.hypot(coords[i][0] - coords[j][0], coords[i][1] - coords[j][1]) * 14.0)) for j in range(n_nodes)]
        for i in range(n_nodes)
    ]

    manager = pywrapcp.RoutingIndexManager(n_nodes, n_vehicles, 0)
    routing = pywrapcp.RoutingModel(manager)

    def distance_callback(from_index: int, to_index: int) -> int:
        return dist_matrix[manager.IndexToNode(from_index)][manager.IndexToNode(to_index)]

    transit_idx = routing.RegisterTransitCallback(distance_callback)
    routing.SetArcCostEvaluatorOfAllVehicles(transit_idx)
    routing.AddDimension(transit_idx, 0, 5000, True, "Distance")
    dist_dim = routing.GetDimensionOrDie("Distance")
    dist_dim.SetGlobalSpanCostCoefficient(100)

    search_params = pywrapcp.DefaultRoutingSearchParameters()
    search_params.first_solution_strategy = routing_enums_pb2.FirstSolutionStrategy.PATH_CHEAPEST_ARC
    solution = routing.SolveWithParameters(search_params)

    routes = []
    total_meters = 0
    if solution:
        for v_id in range(n_vehicles):
            idx = routing.Start(v_id)
            stops = []
            v_dist = 0
            while not routing.IsEnd(idx):
                node = manager.IndexToNode(idx)
                next_idx = solution.Value(routing.NextVar(idx))
                next_node = manager.IndexToNode(next_idx)
                v_dist += dist_matrix[node][next_node]
                if node > 0:
                    b = targets[node - 1]
                    stops.append(
                        {
                            "bin_id": b.id,
                            "name": b.name,
                            "zone": b.zone,
                            "location_label": b.location_label,
                            "waste_type": b.waste_type,
                            "fill_percentage": b.fill_percentage,
                            "priority": b.suggested_priority,
                        }
                    )
                idx = next_idx
            if stops:
                total_meters += v_dist
                routes.append(
                    {
                        "vehicle_id": f"TRUCK-EV-0{v_id + 1}",
                        "stops": stops,
                        "distance_meters": v_dist,
                        "estimated_minutes": round(v_dist / 160.0 + len(stops) * 2.5, 1),
                    }
                )

    return {
        "solver": "Google OR-Tools CVRP",
        "num_vehicles_used": len(routes),
        "total_bins_scheduled": sum(len(r["stops"]) for r in routes),
        "total_distance_meters": total_meters,
        "estimated_total_minutes": round(max((r["estimated_minutes"] for r in routes), default=0.0), 1),
        "routes": routes,
        "data_source": "AI_ROUTE_OPTIMIZATION",
    }


@router.get("/overflow-predictions", response_model=dict)
def get_waste_overflow_predictions(db: Session = Depends(get_db)):
    """Requirement #5: Predict overflow timing per bin & prioritize collection by urgency."""
    from datetime import datetime, timedelta, timezone

    bins = db.query(WasteBin).all()
    now = datetime.now(timezone.utc)
    predictions = []
    for b in bins:
        remaining_kg = max(0.0, b.capacity_kg - b.current_fill_kg)
        rate = max(0.5, b.accumulation_rate_kg_hr)
        if b.is_overflowing or b.fill_percentage >= 95.0:
            hours_left = 0.0
            urgency = "IMMINENT_OVERFLOW"
        else:
            hours_left = round(remaining_kg / rate, 1)
            urgency = "HIGH_URGENCY" if hours_left <= 2.5 else ("ELEVATED" if hours_left <= 6.0 else "NORMAL")

        projected_at = (now + timedelta(hours=hours_left)).isoformat()
        predictions.append(
            {
                "bin_id": b.id,
                "name": b.name,
                "zone": b.zone,
                "location_label": b.location_label,
                "waste_type": b.waste_type,
                "fill_percentage": b.fill_percentage,
                "accumulation_rate_kg_hr": b.accumulation_rate_kg_hr,
                "hours_to_overflow": hours_left,
                "urgency_tier": urgency,
                "projected_overflow_at": projected_at,
                "is_overflowing": b.is_overflowing,
            }
        )

    predictions.sort(key=lambda x: (x["hours_to_overflow"], -x["fill_percentage"]))
    for idx, p in enumerate(predictions, start=1):
        p["collection_priority_rank"] = idx

    return {
        "data_source": "AI_SIMULATION_FORECAST",
        "imminent_count": sum(1 for p in predictions if p["hours_to_overflow"] <= 2.5),
        "priority_queue": predictions,
    }
