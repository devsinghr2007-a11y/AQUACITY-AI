from fastapi.testclient import TestClient
from backend.main import app


def test_full_backend_flows():
    with TestClient(app) as client:
        # 1. System Health
        res = client.get("/api/system/health")
        assert res.status_code == 200
        health = res.json()
        assert health["software_only_mode"] is True
        assert health["summary"]["monitored_tanks"] == 4
        assert health["summary"]["total_waste_points"] == 6

        # 2. Tank Simulator A-G controls
        for action in ["fill", "drain", "leak", "stop_supply", "restore_supply", "overflow", "reset"]:
            r = client.post("/api/tanks/TANK-01/simulate", json={"action": action})
            assert r.status_code == 200
            assert r.json()["tank"]["data_source"] == "VIRTUAL_IOT_SIMULATOR"

        # 3. Waste simulation & collection
        r_acc = client.post("/api/waste/bins/BIN-02/accumulate", json={"delta_pct": 60.0})
        assert r_acc.status_code == 200
        assert r_acc.json()["bin"]["is_overflowing"] is True

        r_col = client.post("/api/waste/bins/BIN-02/collect", json={"truck_id": "TRUCK-EV-TEST"})
        assert r_col.status_code == 200
        assert r_col.json()["bin"]["fill_percentage"] == 0.0

        # 4. Multi-Agent LangGraph Execution (7 agents) + Insufficient Evidence Guard
        r_ag = client.post(
            "/api/agents/run",
            json={"trigger": "pytest_run", "simulate_insufficient_evidence_for": "TANK-03"},
        )
        assert r_ag.status_code == 200
        ag_data = r_ag.json()
        assert len(ag_data["messages"]) == 7
        assert any(m["agent"] == "AlertAgent" for m in ag_data["messages"])
        tank3_preds = [p for p in ag_data["predictions"] if p["entity_id"] == "TANK-03"]
        assert tank3_preds and tank3_preds[0]["evidence_status"] == "INSUFFICIENT_EVIDENCE"
        assert tank3_preds[0]["predicted_value"] is None

        # Restore sample seed after clearing TANK-03 telemetry
        assert client.post("/api/system/seed/reset").status_code == 200

        # 5. AQUA ASSIST Chatbot grounded in live DB
        r_chat = client.post("/api/chat", json={"question": "Which tank has a leakage warning?"})
        assert r_chat.status_code == 200
        assert "VIRTUAL_IOT_SIMULATOR" in r_chat.json()["answer"]

        # 6. Citizen Portal submission (with priority + AI triage) & admin verification
        r_comp = client.post(
            "/api/complaints",
            data={
                "citizen_name": "Test Student",
                "contact_info": "test@svce.local",
                "category": "WATER_LEAKAGE",
                "priority": "HIGH",
                "location_text": "Courtyard Amphitheatre Valve Box",
                "zone": "Amphitheatre & Central Courtyard",
                "description": "Pipe seepage near underground sump",
            },
        )
        assert r_comp.status_code == 200
        comp = r_comp.json()
        assert comp["data_source"] == "CITIZEN_REPORT_UNVERIFIED"
        assert comp["priority"] == "HIGH"
        assert comp["ai_recommendation"]
        r_ver = client.post(
            f"/api/complaints/{comp['id']}/verify",
            json={"status": "VERIFIED", "verified_by": "QA Admin", "admin_notes": "Confirmed"},
        )
        assert r_ver.status_code == 200
        assert r_ver.json()["data_source"] == "VERIFIED_HUMAN_REPORT"

        # 7. Analytics & Alerts
        assert client.get("/api/analytics/overview").status_code == 200
        assert client.get("/api/alerts").status_code == 200

        # 8. Leak Detective, Rainwater, What-If, Scikit-learn Demand
        r_leak = client.get("/api/leak-detective/scan")
        assert r_leak.status_code == 200
        assert "findings" in r_leak.json()

        r_rain = client.post("/api/rainwater/simulate", json={"rainfall_mm": 40, "duration_hours": 2, "roof_area_m2": 5000, "runoff_coefficient": 0.8, "tank_capacity_liters": 200000})
        assert r_rain.status_code == 200
        assert r_rain.json()["total_harvested_liters"] == 160000.0

        r_wif = client.post("/api/scenarios/run", json={"scenario_key": "consumption_up_40"})
        assert r_wif.status_code == 200
        assert r_wif.json()["simulated"]["consumption_lpm"] > r_wif.json()["baseline"]["consumption_lpm"]

        r_dem = client.post("/api/demand/predict", json={"students_count": 3450, "expected_attendance_pct": 90, "rainfall_mm": 10, "tank_capacity_liters": 170000, "horizon_hours": 24})
        assert r_dem.status_code == 200
        assert len(r_dem.json()["forecast_series"]) == 24

        # 9. OR-Tools Route Optimization, Emergency Map, Sustainability, Finance, Champions, Campuses, PDF, Auth
        r_opt = client.post("/api/waste/optimize-route", json={"num_vehicles": 2, "min_fill_pct": 40})
        assert r_opt.status_code == 200
        assert r_opt.json()["solver"] == "Google OR-Tools CVRP"

        assert client.get("/api/emergency/incidents").status_code == 200
        assert client.get("/api/sustainability/breakdown").status_code == 200
        assert client.post("/api/finance/calculate", json={"water_cost_per_1000l_inr": 68, "collection_cost_per_trip_inr": 420, "trips_per_week": 14, "proposed_upgrade_cost_inr": 185000}).status_code == 200
        assert client.get("/api/champions").status_code == 200
        assert client.get("/api/campuses").status_code == 200

        r_pdf = client.get("/api/reports/pdf?period=weekly")
        assert r_pdf.status_code == 200
        assert r_pdf.headers["content-type"] == "application/pdf"
        assert r_pdf.content.startswith(b"%PDF")

        r_auth = client.post("/api/auth/login", json={"email": "admin@svce.edu.in", "password": "admin123"})
        assert r_auth.status_code == 200
        assert r_auth.json()["user"]["role"] == "ADMIN"
