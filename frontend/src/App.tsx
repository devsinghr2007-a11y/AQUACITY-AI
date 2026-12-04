import React, { useCallback, useEffect, useState } from "react";
import { Menu } from "lucide-react";
import { api, createLiveWebSocket } from "./api/client";
import { NotificationCenter } from "./components/NotificationCenter";
import { PortalLandingView } from "./components/PortalLandingView";
import { Sidebar } from "./components/Sidebar";
import { TopBar } from "./components/TopBar";
import type { AccentColor } from "./components/ThemePicker";
import type {
  AgentExecution,
  AlertItem,
  AnalyticsOverview,
  AppNotification,
  ApprovalRequestItem,
  AuthUser,
  CitizenComplaint,
  FocusTarget3D,
  PredictionItem,
  SystemHealth,
  TankSimAction,
  ViewKey,
  WasteBin,
  WasteCollectionLog,
  WaterTank,
  WorkNotificationItem,
  WorkerProfileItem,
} from "./types/aquacity";
import { AdminLoginGate } from "./views/AdminLoginGate";
import { AlertsView } from "./views/AlertsView";
import { AnalyticsView } from "./views/AnalyticsView";
import { CampusResourcesView } from "./views/CampusResourcesView";
import { ChatbotView } from "./views/ChatbotView";
import { CitizenPortalView } from "./views/CitizenPortalView";
import { DashboardView } from "./views/DashboardView";
import { DemandPredictionView } from "./views/DemandPredictionView";
import { DigitalTwinView } from "./views/DigitalTwinView";
import { EmergencyMapView } from "./views/EmergencyMapView";
import { LoginStatsView } from "./views/LoginStatsView";
import { MultiAgentView } from "./views/MultiAgentView";
import { ReportsView } from "./views/ReportsView";
import { SettingsView } from "./views/SettingsView";
import { SustainabilityView } from "./views/SustainabilityView";
import { TankSimulatorView } from "./views/TankSimulatorView";
import { WasteManagementView } from "./views/WasteManagementView";
import { WhatIfSimulatorView } from "./views/WhatIfSimulatorView";
import { WorkerPortalView } from "./views/WorkerPortalView";

const STORAGE_KEY_ADMIN = "svce_aquacity_admin";
const STORAGE_KEY_PORTAL = "svce_aquacity_portal_user";

function getDefaultViewForRole(role: AuthUser["role"]): ViewKey {
  if (role === "ADMIN") return "dashboard";
  if (role === "STAFF") return "campus-resources";
  if (role === "WORKER") return "worker-portal";
  return "citizen-portal";
}

export function App() {
  const isAdminSite =
    typeof window !== "undefined" &&
    (window.location.port === "5174" || window.location.pathname.toLowerCase().startsWith("/admin"));
  const storageKey = isAdminSite ? STORAGE_KEY_ADMIN : STORAGE_KEY_PORTAL;

  const [theme, setTheme] = useState<"dark" | "light">(() => {
    try {
      return localStorage.getItem("svce_aquacity_theme") === "light" ? "light" : "dark";
    } catch {
      return "dark";
    }
  });

  const [accent, setAccent] = useState<AccentColor>(() => {
    try {
      const saved = localStorage.getItem("svce_aquacity_accent");
      if (saved === "ocean" || saved === "emerald" || saved === "violet" || saved === "rose" || saved === "amber" || saved === "slate") {
        return saved;
      }
      return "ocean";
    } catch {
      return "ocean";
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle("light", theme === "light");
    try {
      localStorage.setItem("svce_aquacity_theme", theme);
    } catch {
      // ignore storage failure
    }
  }, [theme]);

  useEffect(() => {
    document.documentElement.setAttribute("data-accent", accent);
    try {
      localStorage.setItem("svce_aquacity_accent", accent);
    } catch {
      // ignore storage failure
    }
  }, [accent]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === "dark" ? "light" : "dark"));
  }, []);

  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (!saved) return null;
      const parsed = JSON.parse(saved) as AuthUser;
      if (isAdminSite && parsed.role !== "ADMIN") return null;
      if (!isAdminSite && parsed.role === "ADMIN") return null;
      return parsed;
    } catch {
      return null;
    }
  });

  const [activeView, setActiveView] = useState<ViewKey>(() =>
    currentUser ? getDefaultViewForRole(currentUser.role) : isAdminSite ? "dashboard" : "campus-resources"
  );
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const [health, setHealth] = useState<SystemHealth | null>(null);
  const [tanks, setTanks] = useState<WaterTank[]>([]);
  const [bins, setBins] = useState<WasteBin[]>([]);
  const [wasteHistory, setWasteHistory] = useState<WasteCollectionLog[]>([]);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [predictions, setPredictions] = useState<PredictionItem[]>([]);
  const [executions, setExecutions] = useState<AgentExecution[]>([]);
  const [approvals, setApprovals] = useState<ApprovalRequestItem[]>([]);
  const [complaints, setComplaints] = useState<CitizenComplaint[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsOverview | null>(null);
  const [workNotifications, setWorkNotifications] = useState<WorkNotificationItem[]>([]);
  const [workers, setWorkers] = useState<WorkerProfileItem[]>([]);

  const [selectedTankId, setSelectedTankId] = useState<string>("TANK-01");
  const [focusTarget, setFocusTarget] = useState<FocusTarget3D | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [runningAgents, setRunningAgents] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);

  const [toasts, setToasts] = useState<AppNotification[]>([]);
  const [notifHistory, setNotifHistory] = useState<AppNotification[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const handleAuthChange = useCallback(
    (user: AuthUser | null) => {
      setCurrentUser(user);
      if (user) {
        localStorage.setItem(storageKey, JSON.stringify(user));
        setActiveView(getDefaultViewForRole(user.role));
      } else {
        localStorage.removeItem(storageKey);
      }
    },
    [storageKey]
  );

  // Enforce strict role-scoped routes
  useEffect(() => {
    if (!currentUser) return;
    if (currentUser.role === "STUDENT" && activeView !== "citizen-portal") {
      setActiveView("citizen-portal");
    } else if (currentUser.role === "STAFF" && !["campus-resources", "digital-twin"].includes(activeView)) {
      setActiveView("campus-resources");
    } else if (currentUser.role === "WORKER" && !["worker-portal", "settings"].includes(activeView)) {
      setActiveView("worker-portal");
    }
  }, [currentUser, activeView]);

  const pushNotification = useCallback(
    (title: string, message: string, severity: AppNotification["severity"] = "info") => {
      const item: AppNotification = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        title,
        message,
        severity,
        timestamp: new Date().toISOString(),
      };
      setToasts((prev) => [item, ...prev].slice(0, 4));
      setNotifHistory((prev) => [item, ...prev].slice(0, 40));
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== item.id));
      }, 5000);
    },
    []
  );

  const refreshAll = useCallback(async () => {
    try {
      const [h, t, b, wh, al, pr, ex, ap, co, an, wn, wk] = await Promise.all([
        api.getHealth(),
        api.getTanks(),
        api.getBins(),
        api.getWasteHistory(),
        api.getAlerts(),
        api.getPredictions(),
        api.getExecutions(),
        api.getApprovals(),
        api.getComplaints(),
        api.getAnalytics(),
        api.getWorkNotifications().catch(() => []),
        api.getWorkersDirectory().catch(() => []),
      ]);
      setHealth(h);
      setTanks(t);
      setBins(b);
      setWasteHistory(wh);
      setAlerts(al);
      setPredictions(pr);
      setExecutions(ex);
      setApprovals(ap);
      setComplaints(co);
      setAnalytics(an);
      setWorkNotifications(wn);
      setWorkers(wk);
      setApiError(null);
    } catch (err: any) {
      setApiError(err.message || "Unable to reach AquaCity FastAPI backend.");
    }
  }, []);

  useEffect(() => {
    refreshAll();
    const timer = setInterval(refreshAll, 5000);

    let ws: WebSocket | null = null;
    try {
      ws = createLiveWebSocket(
        (msg) => {
          if (msg.type === "telemetry_update" && Array.isArray(msg.new_alerts) && msg.new_alerts.length > 0) {
            msg.new_alerts.forEach((a: any) => {
              pushNotification("New Telemetry Alert", a.title, a.severity === "CRITICAL" ? "critical" : "warning");
            });
          } else if (msg.type === "work_notification_completed") {
            pushNotification("Cleared", msg.message || "Task done", "success");
          }
          refreshAll();
        },
        setWsConnected
      );
    } catch {
      setWsConnected(false);
    }

    return () => {
      clearInterval(timer);
      ws?.close();
    };
  }, [refreshAll, pushNotification]);

  const handleSimulateTank = async (tankId: string, action: TankSimAction) => {
    setBusyAction(`${tankId}:${action}`);
    try {
      const res = await api.simulateTank(tankId, action);
      pushNotification("Tank Simulation Updated", res.message, action === "leak" || action === "overflow" ? "warning" : "success");
      await refreshAll();
    } catch (err: any) {
      pushNotification("Simulation Error", err.message, "critical");
    } finally {
      setBusyAction(null);
    }
  };

  const handleAccumulateBin = async (binId: string, deltaPct = 22) => {
    try {
      const res = await api.accumulateBin(binId, deltaPct);
      pushNotification("Waste Simulation", res.message, res.bin.is_overflowing ? "critical" : "info");
      await refreshAll();
    } catch (err: any) {
      pushNotification("Waste Error", err.message, "critical");
    }
  };

  const handleCollectBin = async (binId: string, truckId = "TRUCK-EV-01") => {
    try {
      const res = await api.collectBin(binId, truckId);
      pushNotification("Waste Collected", res.message, "success");
      await refreshAll();
    } catch (err: any) {
      pushNotification("Collection Error", err.message, "critical");
    }
  };

  const handleRunAgents = async (simulateInsufficientFor?: string) => {
    setRunningAgents(true);
    try {
      const res = await api.runAgents("command_center_trigger", simulateInsufficientFor);
      pushNotification(
        "LangGraph 7-Agent Run Complete",
        `Run ${res.run_id} finished (${res.status}). Quality score: ${Math.round(res.data_quality_score * 100)}%.`,
        "success"
      );
      await refreshAll();
    } catch (err: any) {
      pushNotification("Agent Execution Error", err.message, "critical");
    } finally {
      setRunningAgents(false);
    }
  };

  const handleDecideApproval = async (id: number, decision: "APPROVED" | "REJECTED", note: string) => {
    try {
      const res = await api.decideApproval(id, decision, currentUser?.name || "SVCE Facilities Admin", note);
      pushNotification(`Action ${decision}`, res.execution_note, decision === "APPROVED" ? "success" : "warning");
      await refreshAll();
    } catch (err: any) {
      pushNotification("Approval Error", err.message, "critical");
    }
  };

  const handleVerifyPrediction = async (id: number, outcome: string, accuracy: number) => {
    try {
      await api.verifyPrediction(id, currentUser?.name || "SVCE Operator", outcome, accuracy);
      pushNotification("Prediction Verified", `Recorded outcome: ${outcome}`, "success");
      await refreshAll();
    } catch (err: any) {
      pushNotification("Verification Error", err.message, "critical");
    }
  };

  const handleAcknowledgeAlert = async (id: number, falseAlarm = false) => {
    try {
      await api.acknowledgeAlert(id, currentUser?.name || "Admin Operator", falseAlarm);
      pushNotification("Alert Updated", falseAlarm ? "Flagged as False Alarm." : "Alert acknowledged.", "info");
      await refreshAll();
    } catch (err: any) {
      pushNotification("Alert Error", err.message, "critical");
    }
  };

  const handleApproveAlert = async (id: number) => {
    try {
      await api.approveAlert(id, currentUser?.name || "SVCE Facilities Admin");
      pushNotification("Alert Action Approved", "Remediation approved & alert resolved.", "success");
      await refreshAll();
    } catch (err: any) {
      pushNotification("Alert Error", err.message, "critical");
    }
  };

  const handleApproveWorkNotification = async (id: number, workerEmail?: string, workerName?: string) => {
    try {
      const updated = await api.approveWorkNotification(id, {
        admin_name: currentUser?.name || "SVCE Facilities Admin",
        assigned_worker_email: workerEmail,
        assigned_worker_name: workerName,
      });
      pushNotification(
        "Dispatched to Worker",
        `Admin approved ${updated.notification_code} (${updated.target_work_type.replace(/_/g, " ")})`,
        "success"
      );
      await refreshAll();
    } catch (err: any) {
      pushNotification("Dispatch Error", err.message, "critical");
    }
  };

  const handleRejectWorkNotification = async (id: number) => {
    try {
      await api.rejectWorkNotification(id);
      pushNotification("Notification Dismissed", "Marked dismissed by Admin.", "info");
      await refreshAll();
    } catch (err: any) {
      pushNotification("Dismiss Error", err.message, "critical");
    }
  };

  const handleLocateIn3D = (target: FocusTarget3D) => {
    setFocusTarget(target);
    if (currentUser?.role === "ADMIN" || currentUser?.role === "STAFF") {
      setActiveView("digital-twin");
    }
  };

  const handleSubmitComplaint = async (fd: FormData) => {
    const created = await api.submitComplaint(fd);
    pushNotification("Report Submitted", `Tracking Code: ${created.tracking_code}`, "info");
    await refreshAll();
    return created;
  };

  const handleVerifyComplaint = async (id: number, status: string, notes: string, assignedTeam?: string) => {
    try {
      const updated = await api.verifyComplaint(id, status, currentUser?.name || "Facilities Inspector", notes, assignedTeam);
      pushNotification("Complaint Updated", `${updated.tracking_code} marked ${updated.status}`, "success");
      await refreshAll();
    } catch (err: any) {
      pushNotification("Complaint Error", err.message, "critical");
    }
  };

  const handleToggleSimulation = async () => {
    try {
      const next = !(health?.simulation.running ?? true);
      await api.toggleSimulation(next);
      pushNotification("Virtual IoT Engine", next ? "Simulation resumed." : "Simulation paused.", "info");
      await refreshAll();
    } catch (err: any) {
      pushNotification("Simulation Toggle Error", err.message, "critical");
    }
  };

  // Dedicated Website Separation (#11):
  // /admin -> Dedicated Admin Login Gate & Admin Command Platform
  // /      -> Dedicated Staff / Worker / Student Campus Portal (No Switch Role!)
  if (isAdminSite && (!currentUser || currentUser.role !== "ADMIN")) {
    return <AdminLoginGate theme={theme} accent={accent} onToggleTheme={toggleTheme} onSelectAccent={setAccent} onAuthenticated={handleAuthChange} />;
  }
  if (!isAdminSite && !currentUser) {
    return <PortalLandingView theme={theme} accent={accent} onToggleTheme={toggleTheme} onSelectAccent={setAccent} onAuthenticated={handleAuthChange} />;
  }

  const pendingDispatchCount = workNotifications.filter((w) => w.approval_status === "PENDING_ADMIN_APPROVAL").length;
  const workerTaskCount =
    currentUser?.role === "WORKER"
      ? workNotifications.filter(
          (w) =>
            w.approval_status === "DISPATCHED" &&
            w.task_status !== "COMPLETED" &&
            (w.target_work_type === currentUser.work_type ||
              w.target_work_type === "ALL" ||
              (currentUser.work_type === "CLEANING_SANITATION" && w.target_work_type === "GARBAGE_TAKER"))
        ).length
      : 0;

  return (
    <div className="cyber-grid-bg flex min-h-screen gap-5 p-4 md:p-6">
      {/* Desktop Sidebar */}
      <div className="hidden lg:block">
        <div className="sticky top-6 h-[calc(100vh-3rem)]">
          <Sidebar
            activeView={activeView}
            onSelect={setActiveView}
            criticalAlerts={health?.summary.critical_alerts ?? 0}
            pendingApprovals={health?.summary.pending_approvals ?? 0}
            pendingDispatches={pendingDispatchCount}
            workerTaskCount={workerTaskCount}
            currentUser={currentUser}
          />
        </div>
      </div>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 flex bg-black/60 backdrop-blur-sm lg:hidden" onClick={() => setMobileMenuOpen(false)}>
          <div className="h-full p-3" onClick={(e) => e.stopPropagation()}>
            <Sidebar
              activeView={activeView}
              onSelect={(v) => {
                setActiveView(v);
                setMobileMenuOpen(false);
              }}
              criticalAlerts={health?.summary.critical_alerts ?? 0}
              pendingApprovals={health?.summary.pending_approvals ?? 0}
              pendingDispatches={pendingDispatchCount}
              workerTaskCount={workerTaskCount}
              currentUser={currentUser}
            />
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col gap-5">
        <div className="flex items-center gap-2 lg:block">
          <button
            onClick={() => setMobileMenuOpen(true)}
            className="glass-panel rounded-xl p-3 text-slate-200 lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex-1">
            <TopBar
              health={health}
              wsConnected={wsConnected}
              notificationCount={notifHistory.length}
              currentUser={currentUser}
              isAdminSite={isAdminSite}
              theme={theme}
              accent={accent}
              onToggleTheme={toggleTheme}
              onSelectAccent={setAccent}
              onLogout={() => handleAuthChange(null)}
              onToggleNotifications={() => setDrawerOpen(true)}
              onToggleSimulation={handleToggleSimulation}
              onRefresh={refreshAll}
            />
          </div>
        </div>

        {apiError && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-4 py-2.5 text-xs text-rose-200">
            Backend Connection Warning: {apiError}
          </div>
        )}

        <main className="flex-1 pb-8">
          {activeView === "dashboard" && currentUser?.role === "ADMIN" && (
            <DashboardView
              health={health}
              tanks={tanks}
              bins={bins}
              analytics={analytics}
              predictions={predictions}
              latestExecution={executions[0] || null}
              onNavigate={setActiveView}
              onRunAgents={() => handleRunAgents()}
              runningAgents={runningAgents}
              onCollectBin={handleCollectBin}
              onSelectTankForSim={setSelectedTankId}
              onSimulateTank={handleSimulateTank}
              busyAction={busyAction}
            />
          )}
          {activeView === "digital-twin" && (currentUser?.role === "ADMIN" || currentUser?.role === "STAFF") && (
            <DigitalTwinView
              tanks={tanks}
              bins={bins}
              focusTarget={focusTarget}
              onClearFocusTarget={() => setFocusTarget(null)}
              onNavigate={setActiveView}
              onCollectBin={handleCollectBin}
              onSelectTankForSim={setSelectedTankId}
              onSimulateTank={handleSimulateTank}
              busyAction={busyAction}
            />
          )}
          {activeView === "campus-resources" && (currentUser?.role === "ADMIN" || currentUser?.role === "STAFF") && (
            <CampusResourcesView
              currentUser={currentUser}
              onLocateIn3D={handleLocateIn3D}
              onNotify={pushNotification}
            />
          )}
          {activeView === "worker-portal" && currentUser?.role === "WORKER" && (
            <WorkerPortalView
              currentUser={currentUser}
              tanks={tanks}
              bins={bins}
              onRefresh={refreshAll}
              onNavigate={setActiveView}
              onNotify={pushNotification}
            />
          )}
          {activeView === "tank-simulator" && currentUser?.role === "ADMIN" && (
            <TankSimulatorView
              tanks={tanks}
              selectedTankId={selectedTankId}
              onSelectTank={setSelectedTankId}
              onSimulateAction={handleSimulateTank}
              busyAction={busyAction}
            />
          )}
          {activeView === "waste-management" && currentUser?.role === "ADMIN" && (
            <WasteManagementView
              bins={bins}
              history={wasteHistory}
              workers={workers}
              adminName={currentUser?.name}
              onNotify={pushNotification}
              onRefresh={refreshAll}
              onAccumulate={handleAccumulateBin}
              onCollect={handleCollectBin}
            />
          )}
          {activeView === "ai-predictions" && currentUser?.role === "ADMIN" && <DemandPredictionView />}
          {activeView === "what-if" && currentUser?.role === "ADMIN" && <WhatIfSimulatorView tanks={tanks} />}
          {activeView === "multi-agent" && currentUser?.role === "ADMIN" && (
            <MultiAgentView
              executions={executions}
              approvals={approvals}
              predictions={predictions}
              onRunAgents={handleRunAgents}
              onDecideApproval={handleDecideApproval}
              onVerifyPrediction={handleVerifyPrediction}
              runningAgents={runningAgents}
            />
          )}
          {activeView === "emergency-map" && currentUser?.role === "ADMIN" && <EmergencyMapView />}
          {activeView === "chatbot" && currentUser?.role === "ADMIN" && <ChatbotView />}
          {activeView === "citizen-portal" && (currentUser?.role === "ADMIN" || currentUser?.role === "STUDENT") && (
            <CitizenPortalView
              complaints={complaints}
              currentUser={currentUser}
              onSubmitComplaint={handleSubmitComplaint}
              onVerifyComplaint={handleVerifyComplaint}
            />
          )}
          {activeView === "login-stats" && currentUser?.role === "ADMIN" && <LoginStatsView health={health} />}
          {activeView === "sustainability" && currentUser?.role === "ADMIN" && <SustainabilityView />}
          {activeView === "reports" && currentUser?.role === "ADMIN" && (
            <ReportsView health={health} tanks={tanks} bins={bins} predictions={predictions} />
          )}
          {activeView === "alerts" && currentUser?.role === "ADMIN" && (
            <AlertsView
              alerts={alerts}
              workNotifications={workNotifications}
              workers={workers}
              onAcknowledge={handleAcknowledgeAlert}
              onApprove={handleApproveAlert}
              onApproveWorkNotification={handleApproveWorkNotification}
              onRejectWorkNotification={handleRejectWorkNotification}
              onInspect3D={handleLocateIn3D}
            />
          )}
          {activeView === "analytics" && currentUser?.role === "ADMIN" && <AnalyticsView analytics={analytics} />}
          {activeView === "settings" && (currentUser?.role === "ADMIN" || currentUser?.role === "WORKER") && (
            <SettingsView
              health={health}
              currentUser={currentUser}
              onAuthChange={handleAuthChange}
              onRefresh={refreshAll}
            />
          )}
        </main>
      </div>

      <NotificationCenter
        toasts={toasts}
        history={notifHistory}
        drawerOpen={drawerOpen}
        onDismissToast={(id) => setToasts((prev) => prev.filter((t) => t.id !== id))}
        onCloseDrawer={() => setDrawerOpen(false)}
      />
    </div>
  );
}

export default App;
