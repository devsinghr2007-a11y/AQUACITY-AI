import React from "react";
import type { FocusTarget3D, TankSimAction, ViewKey, WasteBin, WaterTank } from "../types/aquacity";
import { SVCECampusCanvas } from "../components/SVCECampusCanvas";

interface DigitalTwinViewProps {
  tanks: WaterTank[];
  bins: WasteBin[];
  focusTarget?: FocusTarget3D | null;
  onClearFocusTarget?: () => void;
  onNavigate: (view: ViewKey) => void;
  onCollectBin: (binId: string) => Promise<void>;
  onSelectTankForSim: (tankId: string) => void;
  onSimulateTank?: (tankId: string, action: TankSimAction) => Promise<void>;
  busyAction?: string | null;
}

export const DigitalTwinView: React.FC<DigitalTwinViewProps> = ({
  tanks,
  bins,
  focusTarget = null,
  onClearFocusTarget,
  onNavigate,
  onCollectBin,
  onSelectTankForSim,
  onSimulateTank,
  busyAction,
}) => {
  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-2xl font-bold text-white">
          SVCE Bengaluru — 3D Campus Digital Twin
        </h2>
        <p className="text-sm text-slate-400">
          Interactive 3D twin of Sri Venkateshwara College of Engineering, Bengaluru. Hover or click buildings, overhead &amp; underground water tanks, smart waste pods, or explore in First-Person Walk mode.
        </p>
      </div>

      <SVCECampusCanvas
        tanks={tanks}
        bins={bins}
        height={620}
        focusTarget={focusTarget}
        onClearFocusTarget={onClearFocusTarget}
        onNavigate={onNavigate}
        onCollectBin={onCollectBin}
        onSelectTankForSim={onSelectTankForSim}
        onSimulateTank={onSimulateTank}
        busyAction={busyAction}
      />
    </div>
  );
};
