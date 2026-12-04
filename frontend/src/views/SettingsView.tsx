import React from "react";
import { LogOut, UserCheck } from "lucide-react";
import type { AuthUser, SystemHealth } from "../types/aquacity";

interface SettingsViewProps {
  health: SystemHealth | null;
  currentUser: AuthUser | null;
  onAuthChange: (user: AuthUser | null) => void;
  onRefresh: () => Promise<void>;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  currentUser,
  onAuthChange,
}) => {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-bold text-white">Settings</h2>
      </div>

      <div className="glass-panel max-w-xl space-y-4 rounded-2xl p-6">
        <div className="flex items-center gap-2">
          <UserCheck className="h-5 w-5 text-sky-400" />
          <h3 className="font-display text-base font-bold text-white">Profile</h3>
        </div>

        {currentUser && (
          <div className="space-y-3 rounded-xl border border-slate-700/70 bg-slate-900/60 p-4 text-xs">
            <div className="flex items-center justify-between">
              <span className="text-sm font-bold text-white">{currentUser.name}</span>
              <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                {currentUser.role}
              </span>
            </div>
            <div className="space-y-1 text-slate-300">
              <p><strong>Email:</strong> {currentUser.email}</p>
              <p>
                <strong>Role:</strong>{" "}
                {(currentUser.occupation_type || currentUser.work_type || currentUser.role).replace(/_/g, " ")}
              </p>
              {currentUser.department && <p><strong>Dept:</strong> {currentUser.department}</p>}
              {currentUser.mobile_number && <p><strong>Mobile:</strong> {currentUser.mobile_number}</p>}
            </div>
            <button
              onClick={() => onAuthChange(null)}
              className="flex items-center gap-1.5 rounded-xl border border-rose-500/35 bg-rose-500/10 px-3.5 py-2 font-semibold text-rose-200 hover:bg-rose-500/20"
            >
              <LogOut className="h-3.5 w-3.5" />
              Logout
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
