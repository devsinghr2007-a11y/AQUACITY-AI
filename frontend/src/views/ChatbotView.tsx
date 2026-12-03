import React, { useState } from "react";
import { Bot, Send, Sparkles, User } from "lucide-react";
import { api } from "../api/client";
import { ProvenanceBadge } from "../components/ProvenanceBadge";

interface ChatTurn {
  role: "user" | "assistant";
  text: string;
  confidence?: number;
  citations?: Array<{ source: string; label: string }>;
}

const SAMPLE_QUESTIONS = [
  "Which water tank is critical?",
  "Which area has the highest waste accumulation?",
  "Predict water requirements.",
  "Explain the latest alert.",
  "Recommend a water distribution plan.",
  "Which garbage collection route is optimal?",
];

export const ChatbotView: React.FC = () => {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([
    {
      role: "assistant",
      text: "Hello! I am the AquaCity AI Copilot. Every response I give is grounded directly in live backend telemetry, alerts, and LangGraph agent outputs — and I clearly label simulated IoT values vs. human-verified reports.",
      confidence: 0.96,
      citations: [{ source: "VIRTUAL_IOT_SIMULATOR", label: "Live PostgreSQL / SQLite State" }],
    },
  ]);

  const ask = async (q: string) => {
    const trimmed = q.trim();
    if (!trimmed || loading) return;
    setTurns((prev) => [...prev, { role: "user", text: trimmed }]);
    setInput("");
    setLoading(true);
    try {
      const res = await api.chat(trimmed);
      setTurns((prev) => [
        ...prev,
        {
          role: "assistant",
          text: res.answer,
          confidence: res.confidence,
          citations: res.citations,
        },
      ]);
    } catch (err: any) {
      setTurns((prev) => [
        ...prev,
        { role: "assistant", text: `Error querying AquaCity backend: ${err.message || "Unknown error"}` },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-2xl font-bold text-white">AquaCity AI Copilot</h2>
        <p className="text-sm text-slate-400">
          Ask operational questions grounded in live FastAPI telemetry, predictions, alerts, and optimization routes.
        </p>
      </div>

      <div className="flex flex-wrap gap-2">
        {SAMPLE_QUESTIONS.map((q) => (
          <button
            key={q}
            onClick={() => ask(q)}
            className="flex items-center gap-1.5 rounded-full border border-cyan-400/30 bg-cyan-500/10 px-3 py-1.5 text-xs text-cyan-200 transition hover:bg-cyan-500/20"
          >
            <Sparkles className="h-3 w-3" />
            {q}
          </button>
        ))}
      </div>

      <div className="glass-panel flex h-[540px] flex-col rounded-2xl p-4">
        <div className="flex-1 space-y-3 overflow-y-auto pr-2">
          {turns.map((turn, idx) => (
            <div key={idx} className={`flex gap-3 ${turn.role === "user" ? "justify-end" : "justify-start"}`}>
              {turn.role === "assistant" && (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-cyan-400/30 bg-cyan-500/15 text-cyan-300">
                  <Bot className="h-4 w-4" />
                </div>
              )}
              <div
                className={`max-w-2xl rounded-2xl border p-3.5 text-sm ${
                  turn.role === "user"
                    ? "border-purple-400/35 bg-purple-500/20 text-white"
                    : "border-white/10 bg-black/40 text-slate-200"
                }`}
              >
                <div className="whitespace-pre-line leading-relaxed">{turn.text}</div>
                {turn.role === "assistant" && (turn.citations || turn.confidence !== undefined) && (
                  <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-white/10 pt-2 text-[11px]">
                    {turn.confidence !== undefined && (
                      <span className="font-mono text-emerald-300">Confidence {Math.round(turn.confidence * 100)}%</span>
                    )}
                    {turn.citations?.map((c, cIdx) => (
                      <ProvenanceBadge key={cIdx} source={c.source} compact />
                    ))}
                  </div>
                )}
              </div>
              {turn.role === "user" && (
                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border border-purple-400/30 bg-purple-500/15 text-purple-200">
                  <User className="h-4 w-4" />
                </div>
              )}
            </div>
          ))}
          {loading && <div className="text-xs text-cyan-300">Querying live AquaCity telemetry...</div>}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            ask(input);
          }}
          className="mt-3 flex gap-2 border-t border-white/10 pt-3"
        >
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Ask about tank reserves, leakage alerts, waste routes, or forecasts..."
            className="flex-1 rounded-xl border border-cyan-500/25 bg-slate-950/80 px-4 py-2.5 text-sm text-white outline-none focus:border-cyan-400"
          />
          <button
            type="submit"
            disabled={loading || !input.trim()}
            className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:brightness-110 disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            Send
          </button>
        </form>
      </div>
    </div>
  );
};
