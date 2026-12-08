import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { MessageSquareText, Send, X } from "lucide-react";
import { useApp } from "../state/AppContext";
import { answer, type Reply } from "../lib/assistant";

interface Msg {
  from: "me" | "bot";
  reply: Reply;
}

const SUGGESTIONS = ["Give me a summary", "Which project is riskiest?", "What's over budget?", "Overdue tasks", "Due this week", "What should I focus on?"];

export function Assistant() {
  const app = useApp();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [msgs, setMsgs] = useState<Msg[]>([
    { from: "bot", reply: { text: "Hi! Ask me about your projects: risks, budgets, deadlines or tasks. I answer from your own data." } },
  ]);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, open]);

  function ask(q: string) {
    if (!q.trim()) return;
    const reply = answer(q, app.data, app.metrics);
    setMsgs((m) => [...m, { from: "me", reply: { text: q } }, { from: "bot", reply }]);
    setInput("");
  }

  return (
    <div className="assistant">
      {open && (
        <div className="assistant-panel" role="dialog" aria-label="Assistant">
          <div className="assistant-head">
            <MessageSquareText size={18} style={{ color: "var(--accent)" }} />
            <div className="grow">
              <strong>Assistant</strong>
              <div className="tiny faint">Answers from your project data</div>
            </div>
            <button className="icon-btn" onClick={() => setOpen(false)} aria-label="Close assistant">
              <X size={18} />
            </button>
          </div>
          <div className="assistant-msgs">
            {msgs.map((m, i) => (
              <div key={i} className={`msg ${m.from}`}>
                {m.reply.text}
                {m.reply.links && m.reply.links.length > 0 && (
                  <div style={{ marginTop: 8, display: "flex", flexDirection: "column", gap: 4 }}>
                    {m.reply.links.map((l) => (
                      <Link key={l.href + l.label} to={l.href} onClick={() => setOpen(false)}>→ {l.label}</Link>
                    ))}
                  </div>
                )}
              </div>
            ))}
            <div ref={end} />
          </div>
          <div className="suggest">
            {SUGGESTIONS.map((s) => (
              <button key={s} onClick={() => ask(s)}>{s}</button>
            ))}
          </div>
          <form
            className="assistant-input"
            onSubmit={(e: FormEvent) => {
              e.preventDefault();
              ask(input);
            }}
          >
            <input className="input" value={input} onChange={(e) => setInput(e.target.value)} placeholder="Ask about a project, risk or budget…" aria-label="Your question" />
            <button className="btn primary" aria-label="Send"><Send size={16} /></button>
          </form>
        </div>
      )}
      <button className="assistant-fab" onClick={() => setOpen((o) => !o)} aria-label={open ? "Close assistant" : "Open assistant"}>
        {open ? <X size={22} /> : <MessageSquareText size={22} />}
      </button>
    </div>
  );
}
