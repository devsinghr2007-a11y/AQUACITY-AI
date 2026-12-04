import React, { useCallback, useEffect, useState } from "react";
import { Menu } from "lucide-react";
import { api, createLiveWebSocket } from "./api/client";
import { NotificationCenter } from "./components/NotificationCenter";
import { Sidebar } from "./components/Sidebar";
import { TopBar } from "./components/TopBar";
import type {
  AgentExecution,
  AlertItem,
  AnalyticsOverview,
  AppNotification,
  ApprovalRequestItem,
  CitizenComplaint,
  PredictionItem,
  SystemHealth,
  TankSimAction,
  ViewKey,
  WasteBin,
  WasteCollectionLog,
  WaterTank,
} from "./types/aquacity";
import { AlertsView } from "./views/AlertsView";
import { AnalyticsView } from "./views/AnalyticsView";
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

  const [selectedTankId, setSelectedTankId] = useState<string>("TANK-01");
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [runningAgents, setRunningAgents] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [apiError, setApiError] = useState<string | null>(null);
  const [currentUser, setCurrentUser] = useState<{ email: string; role: string; name: string } | null>(null);

  const [toasts, setToasts] = useState<AppNotification[]>([]);
  const [notifHistory, setNotifHistory] = useState<AppNotification[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);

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
      const [h, t, b, wh, al, pr, ex, ap, co, an] = await Promise.all([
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
              onNavigate={setActiveView}
              onCollectBin={handleCollectBin}
              onSelectTankForSim={setSelectedTankId}
              onSimulateTank={handleSimulateTank}
              busyAction={busyAction}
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
              onSubmitComplaint={handleSubmitComplaint}
              onVerifyComplaint={handleVerifyComplaint}
            />
          )}
          {activeView === "sustainability" && <SustainabilityView />}
          {activeView === "reports" && (
            <ReportsView health={health} tanks={tanks} bins={bins} predictions={predictions} />
          )}
          {activeView === "alerts" && (
            <AlertsView alerts={alerts} onAcknowledge={handleAcknowledgeAlert} onApprove={handleApproveAlert} />
          )}
          {activeView === "analytics" && <AnalyticsView analytics={analytics} />}
          {activeView === "settings" && (
            <SettingsView
              health={health}
              currentUser={currentUser}
              onAuthChange={setCurrentUser}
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
