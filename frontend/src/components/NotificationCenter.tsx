import React from "react";
import { AlertTriangle, CheckCircle2, Info, X, Zap } from "lucide-react";
import type { AppNotification } from "../types/aquacity";

interface NotificationCenterProps {
  toasts: AppNotification[];
  history: AppNotification[];
  drawerOpen: boolean;
  onDismissToast: (id: string) => void;
  onCloseDrawer: () => void;
}

const STYLE_MAP = {
  info: "border-cyan-400/40 bg-slate-950/90 text-cyan-200",
  success: "border-emerald-400/40 bg-slate-950/90 text-emerald-200",
  warning: "border-amber-400/40 bg-slate-950/90 text-amber-200",
  critical: "border-rose-500/50 bg-rose-950/85 text-rose-100",
};

const ICON_MAP = {
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  critical: Zap,
};

export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  toasts,
  history,
  drawerOpen,
  onDismissToast,
  onCloseDrawer,
}) => {
  return (
    <>
      {/* Animated floating toasts */}
      <div className="pointer-events-none fixed bottom-5 right-5 z-50 flex w-80 flex-col gap-2.5">
        {toasts.map((t) => {
          const Icon = ICON_MAP[t.severity];
          return (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-start gap-3 rounded-2xl border p-3.5 shadow-2xl backdrop-blur-xl transition-all duration-300 ${STYLE_MAP[t.severity]}`}
            >
              <Icon className="mt-0.5 h-4 w-4 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold">{t.title}</p>
                <p className="mt-0.5 text-xs opacity-85">{t.message}</p>
              </div>
              <button onClick={() => onDismissToast(t.id)} className="opacity-70 hover:opacity-100">
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      {/* Notification slide-over drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-sm" onClick={onCloseDrawer}>
          <div
            className="glass-panel flex h-full w-96 flex-col border-l border-cyan-500/25 p-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="font-display text-base font-semibold text-white">Command Notification Feed</h3>
              <button onClick={onCloseDrawer} className="rounded-lg p-1 text-slate-400 hover:bg-white/10 hover:text-white">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="mt-4 flex-1 space-y-2.5 overflow-y-auto pr-1">
              {history.length === 0 ? (
                <p className="text-xs text-slate-400">No live notifications yet.</p>
              ) : (
                history.map((n) => {
                  const Icon = ICON_MAP[n.severity];
                  return (
                    <div key={n.id} className={`rounded-xl border p-3 ${STYLE_MAP[n.severity]}`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-xs font-semibold">
                          <Icon className="h-3.5 w-3.5" />
                          {n.title}
                        </span>
                        <span className="font-mono text-[10px] opacity-70">
                          {new Date(n.timestamp).toLocaleTimeString()}
                        </span>
                      </div>
                      <p className="mt-1 text-xs opacity-85">{n.message}</p>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
