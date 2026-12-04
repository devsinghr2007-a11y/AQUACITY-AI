import React, { useCallback, useEffect, useState } from "react";
import { Menu } from "lucide-react";
import { api, createLiveWebSocket } from "./api/client";
import { AuthPortalModal } from "./components/AuthPortalModal";
import { NotificationCenter } from "./components/NotificationCenter";
import { Sidebar } from "./components/Sidebar";
import { TopBar } from "./components/TopBar";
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
import { AlertsView } from "./views/AlertsView";
import { AnalyticsView } from "./views/AnalyticsView";
import { CampusResourcesView } from "./views/CampusResourcesView";
import { ChatbotView } from "./views/ChatbotView";
import { CitizenPortalView } from "./views/CitizenPortalView";
import { DashboardView } from "./views/DashboardView";
import { DemandPredictionView } from "./views/DemandPredictionView";
import { DigitalTwinView } from "./views/DigitalTwinView";
import { EmergencyMapView } from "./views/EmergencyMapView";
import { MultiAgentView } from "./views/MultiAgentView";
import { RainwaterView } from "./views/RainwaterView";
import { ReportsView } from "./views/ReportsView";
import { SettingsView } from "./views/SettingsView";
import { SustainabilityView } from "./views/SustainabilityView";
import { TankSimulatorView } from "./views/TankSimulatorView";
import { WasteManagementView } from "./views/WasteManagementView";
import { WhatIfSimulatorView } from "./views/WhatIfSimulatorView";
import { WorkerPortalView } from "./views/WorkerPortalView";

export function App() {
  const [activeView, setActiveView] = useState<ViewKey>("dashboard");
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
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(() => {
    try {
      const saved = localStorage.getItem("svce_aquacity_user");
      return saved ? (JSON.parse(saved) as AuthUser) : null;
    } catch {
      return null;
    }
  });
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authInitialPortal, setAuthInitialPortal] = useState<"ADMIN" | "STUDENT" | "WORKER">("WORKER");

  const [toasts, setToasts] = useState<AppNotification[]>([]);
  const [notifHistory, setNotifHistory] = useState<AppNotification[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const handleAuthChange = useCallback((user: AuthUser | null) => {
    setCurrentUser(user);
    if (user) {
      localStorage.setItem("svce_aquacity_user", JSON.stringify(user));
      if (user.role === "STUDENT") setActiveView("campus-resources");
      else if (user.role === "WORKER") setActiveView("worker-portal");
      else setActiveView("dashboard");
    } else {
      localStorage.removeItem("svce_aquacity_user");
      setActiveView("dashboard");
    }
  }, []);

  // Enforce strict view scoping whenever logged in as STUDENT or WORKER
  useEffect(() => {
    if (!currentUser) return;
    if (currentUser.role === "STUDENT" && !["campus-resources", "citizen-portal"].includes(activeView)) {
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
      const res = await api.decideApproval(id, decision, "Chief City Administrator", note);
      pushNotification(`Action ${decision}`, res.execution_note, decision === "APPROVED" ? "success" : "warning");
      await refreshAll();
    } catch (err: any) {
      pushNotification("Approval Error", err.message, "critical");
    }
  };

  const handleVerifyPrediction = async (id: number, outcome: string, accuracy: number) => {
    try {
      await api.verifyPrediction(id, "Chief Operator", outcome, accuracy);
      pushNotification("Prediction Verified", `Recorded outcome: ${outcome}`, "success");
      await refreshAll();
    } catch (err: any) {
      pushNotification("Verification Error", err.message, "critical");
    }
  };

  const handleAcknowledgeAlert = async (id: number, falseAlarm = false) => {
    try {
      await api.acknowledgeAlert(id, "Admin Operator", falseAlarm);
      pushNotification("Alert Updated", falseAlarm ? "Flagged as False Alarm." : "Alert acknowledged.", "info");
      await refreshAll();
    } catch (err: any) {
      pushNotification("Alert Error", err.message, "critical");
    }
  };

  const handleApproveAlert = async (id: number) => {
    try {
      await api.approveAlert(id, "Chief City Administrator");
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
    if (!currentUser || currentUser.role === "ADMIN") {
      setActiveView("digital-twin");
    } else if (currentUser.role === "STUDENT") {
      pushNotification("SVCE 3D Block Reference", `Located: ${target.label}`, "info");
    }
  };

  const handleSubmitComplaint = async (fd: FormData) => {
    const created = await api.submitComplaint(fd);
    pushNotification("Citizen Report Received", `Tracking Code: ${created.tracking_code}`, "info");
    await refreshAll();
    return created;
  };

  const handleVerifyComplaint = async (id: number, status: string, notes: string, assignedTeam?: string) => {
    try {
      const updated = await api.verifyComplaint(id, status, currentUser?.name || "Municipal Inspector", notes, assignedTeam);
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
    <div className="cyber-grid-bg flex min-h-screen gap-4 p-3 md:p-5">
      {/* Desktop Sidebar */}
      <div className="hidden lg:block">
        <div className="sticky top-5 h-[calc(100vh-2.5rem)]">
          <Sidebar
            activeView={activeView}
            onSelect={setActiveView}
            criticalAlerts={health?.summary.critical_alerts ?? 0}
            pendingApprovals={health?.summary.pending_approvals ?? 0}
            pendingDispatches={pendingDispatchCount}
            workerTaskCount={workerTaskCount}
            currentUser={currentUser}
            onOpenAuth={() => {
              setAuthInitialPortal("WORKER");
              setAuthModalOpen(true);
            }}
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
              onOpenAuth={() => {
                setMobileMenuOpen(false);
                setAuthInitialPortal("WORKER");
                setAuthModalOpen(true);
              }}
            />
          </div>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col gap-4">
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
              onOpenAuth={(portal) => {
                setAuthInitialPortal(portal || "WORKER");
                setAuthModalOpen(true);
              }}
              onLogout={() => handleAuthChange(null)}
              onToggleNotifications={() => setDrawerOpen(true)}
              onToggleSimulation={handleToggleSimulation}
              onRefresh={refreshAll}
            />
          </div>
        </div>

        {apiError && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-950/60 px-4 py-2.5 text-xs text-rose-200">
            Backend Connection Warning: {apiError} (Ensure FastAPI server is running on port 8000.)
          </div>
        )}

        <main className="flex-1 pb-6">
          {activeView === "dashboard" && (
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
          {activeView === "digital-twin" && (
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
          {activeView === "campus-resources" && (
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
          {activeView === "tank-simulator" && (
            <TankSimulatorView
              tanks={tanks}
              selectedTankId={selectedTankId}
              onSelectTank={setSelectedTankId}
              onSimulateAction={handleSimulateTank}
              busyAction={busyAction}
            />
          )}
          {activeView === "waste-management" && (
            <WasteManagementView
              bins={bins}
              history={wasteHistory}
              onAccumulate={handleAccumulateBin}
              onCollect={handleCollectBin}
            />
          )}
          {activeView === "rainwater" && <RainwaterView />}
          {activeView === "ai-predictions" && <DemandPredictionView />}
          {activeView === "what-if" && <WhatIfSimulatorView tanks={tanks} />}
          {activeView === "multi-agent" && (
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
          {activeView === "emergency-map" && <EmergencyMapView />}
          {activeView === "chatbot" && <ChatbotView />}
          {activeView === "citizen-portal" && (
            <CitizenPortalView
              complaints={complaints}
              currentUser={currentUser}
              onSubmitComplaint={handleSubmitComplaint}
              onVerifyComplaint={handleVerifyComplaint}
            />
          )}
          {activeView === "sustainability" && <SustainabilityView />}
          {activeView === "reports" && (
            <ReportsView health={health} tanks={tanks} bins={bins} predictions={predictions} />
          )}
          {activeView === "alerts" && (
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
          {activeView === "analytics" && <AnalyticsView analytics={analytics} />}
          {activeView === "settings" && (
            <SettingsView
              health={health}
              currentUser={currentUser}
              onAuthChange={handleAuthChange}
              onOpenAuthModal={(portal) => {
                setAuthInitialPortal(portal || "WORKER");
                setAuthModalOpen(true);
              }}
              onRefresh={refreshAll}
            />
          )}
        </main>
      </div>

      <AuthPortalModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={handleAuthChange}
        initialPortal={authInitialPortal}
      />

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
