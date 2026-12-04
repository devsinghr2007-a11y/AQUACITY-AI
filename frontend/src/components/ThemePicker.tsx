import React from "react";
import { Moon, Palette, Sun } from "lucide-react";

export type AccentColor = "ocean" | "emerald" | "violet" | "rose" | "amber" | "slate";

export const ACCENT_CHOICES: Array<{ key: AccentColor; label: string; hex: string }> = [
  { key: "ocean", label: "Ocean", hex: "#0ea5e9" },
  { key: "emerald", label: "Emerald", hex: "#10b981" },
  { key: "violet", label: "Violet", hex: "#8b5cf6" },
  { key: "rose", label: "Rose", hex: "#f43f5e" },
  { key: "amber", label: "Amber", hex: "#f59e0b" },
  { key: "slate", label: "Slate", hex: "#64748b" },
];

interface ThemePickerProps {
  theme: "dark" | "light";
  accent: AccentColor;
  onToggleTheme: () => void;
  onSelectAccent: (color: AccentColor) => void;
}

export const ThemePicker: React.FC<ThemePickerProps> = ({
  theme,
  accent,
  onToggleTheme,
  onSelectAccent,
}) => {
  return (
    <div className="flex items-center gap-2">
      <div
        title="Theme Colour"
        className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/70 px-2.5 py-1.5"
      >
        <Palette className="h-3.5 w-3.5 text-slate-400" />
        {ACCENT_CHOICES.map((c) => (
          <button
            key={c.key}
            type="button"
            title={c.label}
            onClick={() => onSelectAccent(c.key)}
            className={`h-3.5 w-3.5 rounded-full transition-transform ${
              accent === c.key ? "scale-125 ring-2 ring-white/80" : "opacity-75 hover:opacity-100"
            }`}
            style={{ backgroundColor: c.hex }}
          />
        ))}
      </div>

      <button
        type="button"
        onClick={onToggleTheme}
        title={theme === "dark" ? "Light" : "Dark"}
        className="flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/70 px-3 py-1.5 text-xs font-medium text-slate-200"
      >
        {theme === "dark" ? <Sun className="h-3.5 w-3.5 text-amber-300" /> : <Moon className="h-3.5 w-3.5 text-sky-600" />}
        {theme === "dark" ? "Light" : "Dark"}
      </button>
    </div>
  );
};
