from fastapi.testclient import TestClient
from backend.main import app


def test_full_backend_flows(monkeypatch):
    monkeypatch.setenv("AQUACITY_TESTING", "1")
    for k in ("SMTP_HOST", "SMTP_USER", "SMTP_PASSWORD", "FAST2SMS_API_KEY", "TWILIO_ACCOUNT_SID", "TWILIO_AUTH_TOKEN"):
        monkeypatch.setenv(k, "")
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

        # 10. PS 3.2 Staff-Only Booking, Department Conflict, Waste Detection & Reallocation
        r_res = client.get("/api/resources")
        assert r_res.status_code == 200
        res_data = r_res.json()
        assert res_data["summary"]["total_resources"] >= 8
        assert len(res_data["waste_detections"]) >= 1
        assert len(res_data["reallocation_suggestions"]) >= 1

        # Students cannot book rooms (403 Forbidden)
        student_book = {
            "resource_id": "RES-CLS-N204",
            "booked_by_email": "student@svce.edu.in",
            "booked_by_name": "Test Student",
            "booked_by_role": "STUDENT",
            "department": "CSE",
            "purpose": "Student Unauthorized Booking Attempt",
            "booking_date": "2026-12-15",
            "start_time": "10:00",
            "end_time": "11:30",
            "attendees_count": 30,
        }
        assert client.post("/api/resources/bookings", json=student_book).status_code == 403

        # Staff booking + Department conflict identification
        staff_book = {**student_book, "booked_by_email": "staff@svce.edu.in", "booked_by_name": "Dr. Kavitha S", "booked_by_role": "STAFF", "purpose": "CSE Compiler Lecture"}
        r_bk1 = client.post("/api/resources/bookings", json=staff_book)
        assert r_bk1.status_code == 200
        r_bk2 = client.post("/api/resources/bookings", json={**staff_book, "department": "ECE", "booked_by_email": "labstaff@svce.edu.in"})
        assert r_bk2.status_code == 409
        conflict_detail = r_bk2.json()["detail"]
        assert "CSE Department" in conflict_detail["message"]
        assert len(conflict_detail["alternatives"]) >= 1

        # Demand spike intelligent reallocation
        r_spike = client.post("/api/resources/demand-spike", json={"department": "ECE", "resource_type": "LAB", "required_seats": 35})
        assert r_spike.status_code == 200
        assert len(r_spike.json()["recommended_alternatives"]) >= 1

        # Admin seat capacity update (and reject non-admin)
        assert client.patch("/api/resources/RES-CLS-N204/capacity", json={"capacity": 80, "actor_role": "STAFF"}).status_code == 403
        r_cap = client.patch("/api/resources/RES-CLS-N204/capacity", json={"capacity": 80, "actor_role": "ADMIN"})
        assert r_cap.status_code == 200 and r_cap.json()["capacity"] == 80

        # 10b. Water Depletion Intelligence, Distribution Equity Monitor & Waste Overflow Prediction
        r_dep = client.get("/api/water/depletion-intelligence")
        assert r_dep.status_code == 200
        assert len(r_dep.json()["tanks"]) == 4

        r_eq = client.get("/api/water/equity-monitor")
        assert r_eq.status_code == 200
        assert "equity_score" in r_eq.json() and len(r_eq.json()["zones"]) == 4

        r_ovf = client.get("/api/waste/overflow-predictions")
        assert r_ovf.status_code == 200
        assert len(r_ovf.json()["priority_queue"]) == 6

        # 10c. Admin Login & Occupation Stats
        r_lstats = client.get("/api/admin/login-stats")
        assert r_lstats.status_code == 200
        assert r_lstats.json()["total_logins"] >= 1
        assert len(r_lstats.json()["occupation_breakdown"]) >= 1

        # 11. Email OTP & Worker Signup (Email verification only)
        test_worker_email = "pytest.worker@svce.edu.in"
        test_worker_mobile = "+919900112233"
        otp_em = client.post("/api/auth/send-otp", json={"target": test_worker_email, "channel": "EMAIL", "purpose": "REGISTER"})
        assert otp_em.status_code == 200
        em_code = otp_em.json()["demo_otp_preview"] or "000000"

        r_reg = client.post(
            "/api/auth/register-worker",
            json={
                "full_name": "Pytest Worker",
                "work_type": "GARBAGE_TAKER",
                "mobile_number": test_worker_mobile,
                "email": test_worker_email,
                "password": "worker123",
                "email_otp": em_code,
            },
        )
        assert r_reg.status_code in (200, 409)

        # 12. Tank/Sump Full Auto-Shutoff + Admin Notification
        client.post("/api/tanks/TANK-01/simulate", json={"action": "reset"})
        last_tank = None
        for _ in range(3):
            r_fill = client.post("/api/tanks/TANK-01/simulate", json={"action": "fill"})
            assert r_fill.status_code == 200
            last_tank = r_fill.json()["tank"]
        assert last_tank["auto_shutoff_triggered"] is True
        assert last_tank["supply_active"] is False
        assert last_tank["inlet_rate_lpm"] == 0.0

        # 13. Full Bin -> Admin Approval -> Garbage Taker Notification + Empty Bin
        client.post("/api/waste/bins/BIN-04/accumulate", json={"delta_pct": 80.0})
        pending_wns = client.get("/api/work-notifications?approval_status=PENDING_ADMIN_APPROVAL").json()
        bin04_wn = next(w for w in pending_wns if w["entity_id"] == "BIN-04" and w["event_type"] == "BIN_FULL")
        r_app_bin = client.post(f"/api/work-notifications/{bin04_wn['id']}/approve", json={"admin_name": "Pytest Admin"})
        assert r_app_bin.status_code == 200
        assert r_app_bin.json()["approval_status"] == "DISPATCHED"

        r_comp_bin = client.post(
            f"/api/work-notifications/{bin04_wn['id']}/complete",
            json={"worker_name": "Pytest Garbage Taker", "resolution_note": "Emptied into EV cart"},
        )
        assert r_comp_bin.status_code == 200
        assert r_comp_bin.json()["notification"]["task_status"] == "COMPLETED"

        # 14. Water Leak -> Admin Approval -> Repair Team 3D Pinpoint + Seal Leak
        client.post("/api/tanks/TANK-03/simulate", json={"action": "leak"})
        pending_wns2 = client.get("/api/work-notifications?approval_status=PENDING_ADMIN_APPROVAL").json()
        leak03_wn = next(w for w in pending_wns2 if w["entity_id"] == "TANK-03" and w["event_type"] == "WATER_LEAK")
        assert leak03_wn["focus_coords"]["x"] != 0.0
        r_app_leak = client.post(f"/api/work-notifications/{leak03_wn['id']}/approve", json={"admin_name": "Pytest Admin"})
        assert r_app_leak.json()["approval_status"] == "DISPATCHED"
        r_comp_leak = client.post(
            f"/api/work-notifications/{leak03_wn['id']}/complete",
            json={"worker_name": "Pytest Plumber", "resolution_note": "Pipe joint sealed"},
        )
        assert r_comp_leak.status_code == 200
        assert client.get("/api/tanks/TANK-03").json()["is_leaking"] is False

        # Restore clean demo baseline after verification
        assert client.post("/api/system/seed/reset").status_code == 200
