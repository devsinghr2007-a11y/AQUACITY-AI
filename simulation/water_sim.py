from datetime import datetime, timezone
import random
from database.models import WaterTank


def compute_depletion_minutes(tank: WaterTank) -> float | None:
    """Return estimated minutes until tank empties, or None if net inflow >= 0."""
    effective_inlet = tank.inlet_rate_lpm if tank.supply_active else 0.0
    net_flow = effective_inlet - tank.consumption_rate_lpm - (tank.leakage_rate_lpm if tank.is_leaking else 0.0)
    if net_flow >= -0.01:
        return None
    if tank.current_volume_liters <= 0:
        return 0.0
    return round(tank.current_volume_liters / abs(net_flow), 1)


def step_water_tank(tank: WaterTank, dt_seconds: float) -> dict:
    """Advance simulated water physics for one tank over dt_seconds."""
    dt_minutes = dt_seconds / 60.0
    # Add subtle realistic IoT jitter (+/- 3%)
    demand_jitter = 1.0 + random.uniform(-0.03, 0.03)
    inlet_jitter = 1.0 + random.uniform(-0.02, 0.02)

    effective_inlet = (tank.inlet_rate_lpm * inlet_jitter) if tank.supply_active else 0.0
    effective_consumption = tank.consumption_rate_lpm * demand_jitter
    effective_leak = tank.leakage_rate_lpm if tank.is_leaking else 0.0

    # If in draining simulation mode, boost outflow temporarily
    if tank.simulation_mode == "draining" and effective_consumption <= effective_inlet:
        effective_consumption = effective_inlet + 80.0

    net_lpm = effective_inlet - effective_consumption - effective_leak
    new_volume = tank.current_volume_liters + net_lpm * dt_minutes

    if new_volume >= tank.capacity_liters:
        if tank.simulation_mode == "overflow" or net_lpm > 5.0:
            tank.is_overflowing = True
            new_volume = tank.capacity_liters
        else:
            tank.is_overflowing = False
            new_volume = tank.capacity_liters
    elif new_volume <= 0.0:
        new_volume = 0.0
        tank.is_overflowing = False
    else:
        tank.is_overflowing = False

    tank.current_volume_liters = round(new_volume, 2)
    fill_ratio = tank.current_volume_liters / max(tank.capacity_liters, 1.0)
    base_pressure = 1.4 + fill_ratio * 2.8 - (0.6 if tank.is_leaking else 0.0) - (0.9 if not tank.supply_active else 0.0)
    tank.pressure_bar = round(max(0.4, base_pressure + random.uniform(-0.05, 0.05)), 2)
    tank.quality_ph = round(7.2 + random.uniform(-0.12, 0.12), 2)
    tank.last_telemetry_at = datetime.now(timezone.utc)
    tank.data_source = "VIRTUAL_IOT_SIMULATOR"

    return {
        "tank_id": tank.id,
        "volume_liters": tank.current_volume_liters,
        "fill_percentage": round(fill_ratio * 100.0, 1),
        "net_lpm": round(net_lpm, 2),
        "depletion_minutes": compute_depletion_minutes(tank),
    }


def apply_tank_action(tank: WaterTank, action: str) -> str:
    """Apply A-G Virtual Water Tank Simulator controls."""
    now = datetime.now(timezone.utc)
    if action == "fill":
        tank.supply_active = True
        tank.is_leaking = False
        tank.leakage_rate_lpm = 0.0
        tank.is_overflowing = False
        tank.simulation_mode = "filling"
        tank.inlet_rate_lpm = max(260.0, tank.consumption_rate_lpm + 160.0)
        tank.current_volume_liters = round(min(tank.capacity_liters, tank.current_volume_liters + tank.capacity_liters * 0.14), 2)
        msg = f"Activated high-flow fill valve on {tank.id} (inlet {tank.inlet_rate_lpm:.0f} L/min)."
    elif action == "drain":
        tank.simulation_mode = "draining"
        tank.is_overflowing = False
        tank.inlet_rate_lpm = 20.0
        tank.consumption_rate_lpm = max(180.0, tank.consumption_rate_lpm)
        tank.current_volume_liters = round(max(0.0, tank.current_volume_liters - tank.capacity_liters * 0.14), 2)
        msg = f"Opened rapid drain discharge on {tank.id}; level reduced."
    elif action == "leak":
        tank.is_leaking = True
        tank.leakage_rate_lpm = 58.0
        tank.simulation_mode = "leakage"
        tank.pressure_bar = round(max(0.8, tank.pressure_bar - 0.7), 2)
        msg = f"Injected simulated pipe leakage (58.0 L/min) on {tank.id}."
    elif action == "stop_supply":
        tank.supply_active = False
        tank.is_overflowing = False
        tank.simulation_mode = "supply_stopped"
        msg = f"Closed main inlet supply valve for {tank.id}."
    elif action == "restore_supply":
        tank.supply_active = True
        tank.is_leaking = False
        tank.leakage_rate_lpm = 0.0
        tank.is_overflowing = False
        tank.simulation_mode = "normal"
        tank.inlet_rate_lpm = 140.0
        tank.consumption_rate_lpm = 105.0
        msg = f"Restored nominal supply & sealed leak state on {tank.id}."
    elif action == "overflow":
        tank.supply_active = True
        tank.is_leaking = False
        tank.leakage_rate_lpm = 0.0
        tank.simulation_mode = "overflow"
        tank.inlet_rate_lpm = 340.0
        tank.consumption_rate_lpm = 60.0
        tank.current_volume_liters = tank.capacity_liters
        tank.is_overflowing = True
        msg = f"Simulated upper-spillway overflow condition on {tank.id}."
    elif action == "reset":
        tank.supply_active = True
        tank.is_leaking = False
        tank.leakage_rate_lpm = 0.0
        tank.is_overflowing = False
        tank.simulation_mode = "normal"
        tank.inlet_rate_lpm = 125.0
        tank.consumption_rate_lpm = 95.0
        tank.current_volume_liters = round(tank.capacity_liters * 0.72, 2)
        tank.pressure_bar = 3.5
        msg = f"Reset {tank.id} virtual telemetry to baseline (72% capacity)."
    else:
        raise ValueError(f"Unsupported tank simulator action: {action}")

    tank.last_telemetry_at = now
    tank.updated_at = now
    tank.data_source = "VIRTUAL_IOT_SIMULATOR"
    return msg
