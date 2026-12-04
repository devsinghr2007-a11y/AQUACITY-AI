from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from ai_agents.graph import run_aquacity_agents
from backend.config import APP_NAME, AUTO_RUN_SIMULATION, CORS_ORIGINS, SIMULATION_TICK_SECONDS, UPLOAD_DIR
from backend.routers import (
    agents,
    alerts,
    analytics,
    campus_ops,
    chat,
    complaints,
    predictions,
    resources,
    system,
    tanks,
    telemetry,
    waste,
    waste_intel,
    water_intel,
    work_notifications,
)
from backend.ws_hub import ws_hub
from database.models import AgentExecution
from database.mongo_store import sync_all_collections_to_mongo
from database.seed import seed_database
from database.session import SessionLocal, init_db
from simulation.engine import simulation_engine

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    db = SessionLocal()
    try:
        seed_database(db)
        if db.query(AgentExecution).count() == 0:
            run_aquacity_agents(db, trigger="startup_bootstrap")
        sync_all_collections_to_mongo(db)
    finally:
        db.close()

    simulation_engine.tick_seconds = SIMULATION_TICK_SECONDS
    simulation_engine.set_broadcaster(ws_hub.broadcast)
    if AUTO_RUN_SIMULATION:
        simulation_engine.start()
    yield
    await simulation_engine.stop()


app = FastAPI(
    title=f"{APP_NAME} API",
    description="Intelligent Water & Waste Management Platform — Software-Only Virtual IoT, 3D Digital Twin & LangGraph Multi-Agent Backend.",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=str(UPLOAD_DIR)), name="uploads")

app.include_router(system.router)
app.include_router(tanks.router)
app.include_router(waste.router)
app.include_router(telemetry.router)
app.include_router(agents.router)
app.include_router(predictions.router)
app.include_router(alerts.router)
app.include_router(complaints.router)
app.include_router(analytics.router)
app.include_router(chat.router)
app.include_router(water_intel.router)
app.include_router(waste_intel.router)
app.include_router(campus_ops.router)
app.include_router(resources.router)
app.include_router(work_notifications.router)


@app.websocket("/ws/live")
async def live_websocket(websocket: WebSocket):
    await ws_hub.connect(websocket)
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        ws_hub.disconnect(websocket)
