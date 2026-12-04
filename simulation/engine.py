import asyncio
import logging
from datetime import datetime, timezone
from typing import Callable, Awaitable

from backend.services.notification_helpers import (
    ensure_bin_full_work_notification,
    ensure_leak_work_notification,
    ensure_tank_full_admin_notification,
)
from database.models import Alert, TelemetryRecord, WasteBin, WaterTank
from database.session import SessionLocal
from simulation.waste_sim import step_waste_bin
from simulation.water_sim import step_water_tank

logger = logging.getLogger("aquacity.simulation")


class VirtualIoTSimulationEngine:
    """Software-only virtual IoT telemetry generator & physics simulator."""

    def __init__(self, tick_seconds: float = 3.0):
        self.tick_seconds = tick_seconds
        self.running = False
        self._task: asyncio.Task | None = None
        self._broadcaster: Callable[[dict], Awaitable[None]] | None = None
        self.tick_count = 0

    def set_broadcaster(self, broadcaster: Callable[[dict], Awaitable[None]]) -> None:
        self._broadcaster = broadcaster

    def start(self) -> None:
        if not self.running:
            self.running = True
            self._task = asyncio.create_task(self._loop())
            logger.info("Virtual IoT Simulation Engine started (tick=%.1fs)", self.tick_seconds)

    async def stop(self) -> None:
        self.running = False
        if self._task:
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
            self._task = None

    async def _loop(self) -> None:
        while self.running:
            try:
                await asyncio.sleep(self.tick_seconds)
                if self.running:
                    await self.run_single_tick()
            except asyncio.CancelledError:
                break
            except Exception as exc:
                logger.exception("Simulation tick error: %s", exc)

    def _ensure_alert(self, db, entity_id: str, category: str, severity: str, title: str, description: str, requires_approval: bool = False) -> Alert | None:
        existing = (
            db.query(Alert)
            .filter(Alert.entity_id == entity_id, Alert.category == category, Alert.status == "ACTIVE", Alert.severity == severity)
            .first()
        )
        if existing:
            return None
        alert = Alert(
            title=title,
            description=description,
            severity=severity,
            category=category,
            entity_id=entity_id,
            data_source="VIRTUAL_IOT_SIMULATOR",
            status="ACTIVE",
            requires_approval=requires_approval,
            approval_status="PENDING" if requires_approval else "NOT_REQUIRED",
        )
        db.add(alert)
        return alert

    async def run_single_tick(self) -> dict:
        self.tick_count += 1
        db = SessionLocal()
        new_alerts: list[dict] = []
        try:
            tanks = db.query(WaterTank).all()
            bins = db.query(WasteBin).all()
            now = datetime.now(timezone.utc)

            for tank in tanks:
                res = step_water_tank(tank, self.tick_seconds)
                # Persist telemetry every 2nd tick to keep history rich without excessive row growth
                if self.tick_count % 2 == 0:
                    db.add(
                        TelemetryRecord(
                            entity_type="water_tank",
                            entity_id=tank.id,
                            metric_name="volume_liters",
                            metric_value=tank.current_volume_liters,
                            unit="L",
                            data_source="VIRTUAL_IOT_SIMULATOR",
                            is_verified=False,
                            freshness_seconds=0.0,
                            anomaly_flag=tank.is_leaking or tank.is_overflowing,
                            recorded_at=now,
                        )
                    )
                    db.add(
                        TelemetryRecord(
                            entity_type="water_tank",
                            entity_id=tank.id,
                            metric_name="consumption_lpm",
                            metric_value=tank.consumption_rate_lpm,
                            unit="L/min",
                            data_source="VIRTUAL_IOT_SIMULATOR",
                            is_verified=False,
                            freshness_seconds=0.0,
                            anomaly_flag=tank.is_leaking,
                            recorded_at=now,
                        )
                    )

                if res.get("auto_shutoff_triggered"):
                    wn_full = ensure_tank_full_admin_notification(db, tank)
                    if wn_full:
                        new_alerts.append({"title": wn_full.title, "severity": "WARNING"})

                fill_pct = res["fill_percentage"]
                if fill_pct <= 18.0:
                    created = self._ensure_alert(
                        db,
                        tank.id,
                        "WATER",
                        "CRITICAL",
                        f"Critical Depletion Risk: {tank.name} ({tank.id})",
                        f"Simulated tank reserve fell to {fill_pct:.1f}% ({tank.current_volume_liters:,.0f} L).",
                        requires_approval=True,
                    )
                    if created:
                        new_alerts.append({"title": created.title, "severity": created.severity})
                elif tank.is_leaking:
                    ensure_leak_work_notification(db, tank)
                    created = self._ensure_alert(
                        db,
                        tank.id,
                        "WATER",
                        "WARNING",
                        f"Leakage Signature Active: {tank.id}",
                        f"Simulated pipe loss of {tank.leakage_rate_lpm:.1f} L/min detected.",
                        requires_approval=True,
                    )
                    if created:
                        new_alerts.append({"title": created.title, "severity": created.severity})
                elif tank.is_overflowing:
                    created = self._ensure_alert(
                        db,
                        tank.id,
                        "WATER",
                        "CRITICAL",
                        f"Tank Overflow Detected: {tank.id}",
                        f"Simulated upper-spillway overflow active at {tank.capacity_liters:,.0f} L.",
                        requires_approval=True,
                    )
                    if created:
                        new_alerts.append({"title": created.title, "severity": created.severity})

            for b in bins:
                step_waste_bin(b, self.tick_seconds)
                if self.tick_count % 2 == 0:
                    db.add(
                        TelemetryRecord(
                            entity_type="waste_bin",
                            entity_id=b.id,
                            metric_name="fill_percentage",
                            metric_value=b.fill_percentage,
                            unit="%",
                            data_source="VIRTUAL_IOT_SIMULATOR",
                            is_verified=False,
                            freshness_seconds=0.0,
                            anomaly_flag=b.is_overflowing,
                            recorded_at=now,
                        )
                    )
                if b.is_overflowing or b.fill_percentage >= 85.0:
                    ensure_bin_full_work_notification(db, b)
                if b.is_overflowing:
                    created = self._ensure_alert(
                        db,
                        b.id,
                        "WASTE",
                        "CRITICAL",
                        f"Waste Overflow Detected: {b.name} ({b.id})",
                        f"Simulated bin capacity reached {b.fill_percentage:.1f}% in {b.zone}.",
                        requires_approval=False,
                    )
                    if created:
                        new_alerts.append({"title": created.title, "severity": created.severity})

            db.commit()

            payload = {
                "type": "telemetry_update",
                "tick": self.tick_count,
                "timestamp": now.isoformat(),
                "data_source": "VIRTUAL_IOT_SIMULATOR",
                "new_alerts": new_alerts,
            }
            if self._broadcaster:
                await self._broadcaster(payload)
            return payload
        finally:
            db.close()


simulation_engine = VirtualIoTSimulationEngine()
