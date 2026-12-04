import React, { useEffect, useRef, useState } from "react";
import * as THREE from "three";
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
  "What is the current simulated water level?",
  "Which tank has the lowest water level?",
  "Which area has the highest water consumption?",
  "Which tank runs out soonest (depletion time)?",
  "How evenly is water distributed (equity monitor)?",
  "Which dustbins will overflow soonest?",
  "What happens if one tank becomes unavailable?",
  "How can SVCE improve its sustainability score?",
];

const AquaAssist3DOrb: React.FC<{ thinking: boolean }> = ({ thinking }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const thinkingRef = useRef(thinking);
  thinkingRef.current = thinking;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const size = 210;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 30);
    camera.position.set(0, 0, 5.2);

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setSize(size, size);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    container.innerHTML = "";
    container.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0x93c5fd, 1.4));
    const key = new THREE.DirectionalLight(0x22d3ee, 2.2);
    key.position.set(3, 4, 5);
    scene.add(key);

    const core = new THREE.Mesh(
      new THREE.IcosahedronGeometry(1.15, 2),
      new THREE.MeshPhysicalMaterial({
        color: 0x06b6d4,
        emissive: 0x0284c7,
        emissiveIntensity: 0.45,
        wireframe: true,
      })
    );
    scene.add(core);

    const innerSphere = new THREE.Mesh(
      new THREE.SphereGeometry(0.82, 24, 24),
      new THREE.MeshPhysicalMaterial({
        color: 0x38bdf8,
        emissive: 0x0ea5e9,
        emissiveIntensity: 0.5,
        transparent: true,
        opacity: 0.72,
        roughness: 0.12,
      })
    );
    scene.add(innerSphere);

    const ring1 = new THREE.Mesh(
      new THREE.TorusGeometry(1.55, 0.035, 10, 48),
      new THREE.MeshBasicMaterial({ color: 0x67e8f9 })
    );
    const ring2 = new THREE.Mesh(
      new THREE.TorusGeometry(1.75, 0.025, 10, 48),
      new THREE.MeshBasicMaterial({ color: 0xa855f7 })
    );
    ring2.rotation.x = Math.PI / 3;
    scene.add(ring1, ring2);

    let animId = 0;
    const clock = new THREE.Clock();
    const animate = () => {
      animId = requestAnimationFrame(animate);
      const t = clock.getElapsedTime();
      const speed = thinkingRef.current ? 2.8 : 0.75;
      core.rotation.y = t * speed;
      core.rotation.x = Math.sin(t * 0.7) * 0.35;
      ring1.rotation.z = t * 0.9 * speed;
      ring1.rotation.x = Math.PI / 2.5 + Math.sin(t) * 0.25;
      ring2.rotation.y = -t * 0.8 * speed;
      const pulse = 1.0 + Math.sin(t * (thinkingRef.current ? 7 : 2.5)) * 0.06;
      innerSphere.scale.setScalar(pulse);
      renderer.render(scene, camera);
    };
    animate();

    return () => {
      cancelAnimationFrame(animId);
      renderer.dispose();
    };
  }, []);

  return <div ref={mountRef} className="mx-auto flex items-center justify-center" style={{ width: 210, height: 210 }} />;
};

export const ChatbotView: React.FC = () => {
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [turns, setTurns] = useState<ChatTurn[]>([
    {
      role: "assistant",
      text: "Hello! I am AQUA ASSIST, your 3D SVCE Bengaluru Campus AI Copilot. All answers are grounded directly in live backend telemetry, alerts, and 7-agent outputs — I never fabricate sensor readings.",
      confidence: 0.96,
      citations: [{ source: "VIRTUAL_IOT_SIMULATOR", label: "Live SVCE Telemetry State" }],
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
        <h2 className="font-display text-2xl font-bold text-white">AQUA ASSIST — 3D Campus AI Copilot</h2>
        <p className="text-sm text-slate-400">
          Interactive 3D AI assistant grounded in live SVCE Bengaluru simulated telemetry, alerts, and 7-agent optimization plans.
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

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* 3D Holographic AI Avatar Card */}
        <div className="glass-panel flex flex-col items-center justify-center rounded-2xl p-5 text-center lg:col-span-4">
          <AquaAssist3DOrb thinking={loading} />
          <span className="mt-1 rounded-full border border-cyan-400/35 bg-cyan-500/15 px-3 py-0.5 font-mono text-[11px] text-cyan-200">
            {loading ? "ANALYZING TELEMETRY..." : "AQUA ASSIST ONLINE"}
          </span>
          <h3 className="mt-2 font-display text-base font-bold text-white">SVCE Smart Campus Copilot</h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-400">
            Strictly queries real PostgreSQL / SQLite telemetry &amp; verified reports. Never invents sensor values.
          </p>
        </div>

        {/* Chat Conversation Panel */}
        <div className="glass-panel flex h-[540px] flex-col rounded-2xl p-4 lg:col-span-8">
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
            {loading && <div className="text-xs text-cyan-300">AQUA ASSIST querying live SVCE telemetry...</div>}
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
              placeholder="Ask AQUA ASSIST about SVCE water levels, leaks, dustbins, or alerts..."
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
    </div>
  );
};
