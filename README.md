# AQUACITY AI — SVCE Bengaluru Smart Campus Intelligence Platform

An interactive **3D Smart Campus Digital Twin & Multi-Agent Water and Waste Management Platform** modeled around **Sri Venkateshwara College of Engineering (SVCE), Bengaluru**.

> **Software-Only Transparency & Provenance**
> AQUACITY AI operates strictly as a software digital twin and decision-support platform unless physical telemetry is connected. All outputs are explicitly tagged by provenance:
> - `VIRTUAL_IOT_SIMULATOR`: Live digital twin simulation metrics (tanks, bins, flow rates).
> - `AI_SIMULATION_FORECAST`: Scikit-learn / deterministic AI demand forecasts and scenario simulations.
> - `CITIZEN_REPORT_UNVERIFIED`: Student or staff submissions awaiting verification.
> - `VERIFIED_HUMAN_REPORT` / `PHOTO_VERIFIED`: Admin-verified or photo-attached records.
> - `APPROXIMATION` / `ILLUSTRATIVE_ELEMENT`: Campus dimensions or underground infrastructure not directly measured from architectural blueprints.

---

## Core Architecture & 20 Modules

1. **Advanced 3D SVCE Campus Digital Twin (`frontend/src/components/SVCECampusCanvas.tsx`)**
   - Built in Three.js with SVCE-inspired architectural facades, clock tower, exterior staircases, balconies, cafeteria, amphitheater, sports courts, boys/girls hostels, overhead water tanks, underground cutaway sump (`TANK-04`), pipeline network, and animated waste collection vehicles.
   - Supports Aerial Drone, SVCE Photo, Isometric, Ground Level, Top Map, Building-Level Zoom, First-Person walk (`WASD`/Arrows + D-pad), Day/Night lighting, Weather simulation (`sunny`, `rain`, `overcast`), Live/Historical/Future timeline scrubbing, toggleable infrastructure layers, and an integrated Official SVCE 360° Virtual Tour view (`https://svcengg.edu.in/virtual-tour`).
2. **AI Water Leak Detective (`GET /api/leak-detective/scan`)**
   - Compares inlet vs. outlet flow deltas and unexpected drop rates to flag *suspected* pipeline leaks (never claiming physical confirmation without inspection), animate red pipeline highlights/leak spray in 3D, and support Acknowledge / Investigate / Resolve admin actions.
3. **Rainwater Harvesting Simulator (`POST /api/rainwater/simulate`)**
   - Interactive 3D rainfall intensity, duration, and rooftop catchment simulation estimating harvested volume (`L`), potable savings (`INR`), and storage tank offset.
4. **Virtual 3D Water Tank Simulator**
   - Interactive controls for SVCE tanks (`TANK-01`..`TANK-04`) to adjust water levels, simulate leakages/overflows, and toggle inlet/outlet supply valves.
5. **Smart Waste Management & OR-Tools Route Optimization (`POST /api/waste/optimize-route`)**
   - Tracks 6 campus bins (`BIN-01`..`BIN-06`: General, Dry, Wet, Recyclable) and computes priority-weighted vehicle collection routes using `ortools.constraint_solver.pywrapcp`.
6. **AI Waste Classifier (`POST /api/waste/classify`)**
   - Classifies uploaded waste images or descriptions using Pillow image color/feature heuristics and keyword rules, with human correction feedback logging.
7. **7-Agent LangGraph Control Centre (`ai_agents/graph.py`)**
   - Orchestrates Water Monitoring, Waste Monitoring, Data Verification, Prediction, Route Optimization, Alert, and Supervisor agents with human-in-the-loop approval for recommendations.
8. **Scikit-learn Demand & Waste Forecasting (`POST /api/demand/predict`)**
   - Trains `sklearn.linear_model.Ridge` across student population, temperature, rainfall, and weekday/event schedules to forecast water demand and waste generation.
9. **What-If Crisis & Resilience Simulator (`POST /api/scenarios/run`)**
   - Simulates 8 campus scenarios (Pipe Burst, Monsoon Peak, Hostel Occupancy Surge, Academic Exam Week, Drought Conservation, Tank Maintenance Shutdown, Waste Strike, Zero-Waste Drive).
10. **Citizen & QR Complaint Portal (`POST /api/complaints`)**
    - Supports location QR codes, category/priority triage, photo upload, AI agent verification hooks, and campus team dispatch (`Plumbing`, `Sanitation`, `Electrical`).
11. **Emergency Incident Map & Command (`GET /api/emergency/incidents`)**
    - Real-time campus emergency markers combining tank overflows, suspected leaks, full bins, and high-priority complaints.
12. **Campus Sustainability Score & Breakdown (`GET /api/sustainability/breakdown`)**
    - Transparently computes water conservation, leak control, waste diversion, and citizen resolution sub-scores.
13. **Water Conservation ROI & Financial Calculator (`POST /api/finance/calculate`)**
    - Estimates annual water savings, tanker cost reduction, and rainwater payback periods in INR.
14. **Green Champions Gamification (`GET /api/champions`, `POST /api/champions/award`)**
    - Tracks eco-points and badges across SVCE departments, hostels, and student contributors.
15. **Multi-Campus Scaling & Profiles (`GET /api/campuses`, `POST /api/campuses`)**
    - Stores configurable campus digital twin profiles alongside SVCE Bengaluru.
16. **Automated PDF Sustainability Reports (`GET /api/reports/pdf`)**
    - Generates downloadable multi-section SVCE sustainability & audit PDF reports with `ReportLab`.
17. **Role-Based Demo Authentication (`POST /api/auth/login`, `GET /api/auth/me`)**
    - HMAC-signed token authentication (`AQUACITY_AUTH_SECRET`) with Admin and Student access levels.
18. **AQUA ASSIST AI Chatbot (`POST /api/chat`)**
    - Context-aware assistant querying live simulated tanks, lowest tank, unavailable/stopped supply tanks, bins, rainwater yield, and sustainability metrics without fabricating readings.

19. **PS 3.2 Campus Resource Intelligence & Booking (`backend/routers/resources.py`)**
    - Solves educational resource underutilization, booking conflicts, and real-time visibility across SVCE Classrooms, AI/Civil/ECE Labs, 3D Printers/Flow Rigs, and Auditoriums, with conflict-prevention (`409 Conflict` + alternative room suggestions) and 3D Block Pinpointing.
20. **Role-Scoped Auth, Email/Mobile OTP & Admin-Approved Worker Dispatch (`backend/routers/work_notifications.py`)**
    - Separate portals for **Admin/Owner**, **Students** (strictly scoped to Garbage/Dust complaints & Classroom/Lab booking), and **Workers** (fill Name, Work Type, Mobile OTP + Email OTP delivered via SMTP when configured or local demo preview).
    - **Tank & Sump Full Auto-Shutoff**: Overhead tanks and underground sump automatically stop inlet supply at 100% capacity and notify Admin.
    - **Admin Approval Gate**: Full garbage bins (`BIN_FULL`) notify Garbage Takers and water leaks (`WATER_LEAK`) notify Repair Teams only after Admin approval, with interactive **3D Block Pinpoint** to empty bins or seal leaks on site.

---

## Setup & Local Development

### Prerequisites
- Python 3.11+
- Node.js 18+

### 1. Environment Configuration
Copy `.env.example` to `.env`:
```powershell
Copy-Item .env.example .env
```
Key variables:
- `AQUACITY_AUTH_SECRET`: HMAC signing key for demo Admin/Student tokens (default in `.env.example`: `svce-aquacity-demo-secret-key`).
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL`: Optional SMTP credentials to send real 6-digit OTP verification emails during Worker/Student signup (uses transparent local simulation OTP preview when unset).
- `DATABASE_URL`: PostgreSQL connection string (automatically falls back to local SQLite `aquacity.db` if omitted or unreachable).
- `GEMINI_API_KEY`: Optional Gemini API key (agents run natively with deterministic/statistical logic when unset).
- `CORS_ORIGINS`: Allowed frontend origins.

### 2. Backend Setup
```powershell
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

### 3. Frontend Setup
```powershell
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173`.

### Demo Credentials
- **Admin / Owner**: `admin@svce.edu.in` / `admin123`
- **Student (Scoped to Complaints & Class Booking)**: `student@svce.edu.in` / `student123`
- **Worker — Garbage Taker**: `garbage.worker@svce.edu.in` / `worker123`
- **Worker — Plumbing & Leak Repair**: `repair.worker@svce.edu.in` / `worker123`
- **Worker — Cleaning & Sanitation**: `cleaning.worker@svce.edu.in` / `worker123`

---

## Verification

Run the backend integration test suite and frontend production build:
```powershell
.\.venv\Scripts\python.exe -m pytest -v tests/test_backend.py
cd frontend; npm run build
```
