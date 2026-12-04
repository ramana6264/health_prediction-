import React, { useEffect, useState } from "react";
import { MessageSquareHeart, Send, Trash2 } from "lucide-react";
import { apiRequest } from "../api/client";
import { useApp } from "../context/AppContext";
import { VoiceInputButton } from "../components/VoiceInputButton";

const SUGGESTED_QUESTIONS = [
  "Can my previous medical condition be related to my current symptoms?",
  "What does my blood report mean?",
  "What symptoms should I monitor right now?",
  "When should I visit a doctor?"
];

export function ChatbotPage() {
  const { activeProfile, language, agentMatchContext, setAgentMatchContext } = useApp();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);

  const loadMessages = async () => {
    const res = await apiRequest("/api/chat/messages");
    setMessages(res.messages || []);
  };

  useEffect(() => {
    if (activeProfile) loadMessages();
  }, [activeProfile?.id]);

  const askQuestion = async (q) => {
    const text = q.trim();
    if (!text) return;
    setSending(true);
    setInput("");
    try {
      const res = await apiRequest("/api/chat/ask", {
        method: "POST",
        body: JSON.stringify({ question: text, language })
      });
      setMessages((prev) => [...prev, res.userMessage, res.assistantMessage]);
    } finally {
      setSending(false);
    }
  };

  // If user clicked "View How It Matched in AI Agent" from Symptom Check results, ask automatically
  useEffect(() => {
    if (agentMatchContext?.question && activeProfile) {
      const q = agentMatchContext.question;
      setAgentMatchContext(null);
      askQuestion(q);
    }
  }, [agentMatchContext, activeProfile?.id]);

  const clearChat = async () => {
    await apiRequest("/api/chat/messages", { method: "DELETE" });
    setMessages([]);
  };

  return (
    <div className="max-w-4xl mx-auto space-y-5">
      <div className="rounded-2xl bg-white border border-slate-200 p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
            <MessageSquareHeart className="h-5 w-5 text-teal-600" />
            AI Healthcare Agent
          </h2>
          <p className="text-xs text-slate-600 mt-0.5">
            Ask about symptoms, previous disease matches, lab reports, or when to see a doctor.
          </p>
        </div>
        {messages.length > 0 && (
          <button
            onClick={clearChat}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Clear Chat
          </button>
        )}
      </div>

      <div className="flex flex-wrap gap-2">
        {SUGGESTED_QUESTIONS.map((q) => (
          <button
            key={q}
            type="button"
            disabled={sending}
            onClick={() => askQuestion(q)}
            className="rounded-full border border-slate-200 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:border-teal-400 hover:text-teal-800"
          >
            {q}
          </button>
        ))}
      </div>

      <div className="rounded-2xl bg-white border border-slate-200 p-5 min-h-[360px] max-h-[520px] overflow-y-auto space-y-4">
        {messages.length === 0 ? (
          <div className="text-center py-12 text-sm text-slate-500">
            Ask a health question below or pick a quick question above.
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}
            >
              <div
                className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm whitespace-pre-wrap leading-relaxed ${
                  m.role === "user"
                    ? "bg-teal-600 text-white rounded-tr-sm"
                    : m.structured?.emergency
                    ? "bg-rose-50 border-2 border-rose-400 text-rose-950 rounded-tl-sm"
                    : "bg-slate-100 text-slate-900 rounded-tl-sm"
                }`}
              >
                {m.content}
                {m.structured?.usedHistoryItems?.length > 0 && (
                  <p className="mt-2 pt-2 border-t border-slate-200 text-[11px] text-slate-600">
                    Referenced history: {m.structured.usedHistoryItems.join(" · ")}
                  </p>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      <div className="flex items-center gap-2">
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !sending && input.trim()) {
              askQuestion(input);
            }
          }}
          placeholder="Ask your health question..."
          className="flex-1 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm focus:border-teal-500 focus:outline-none"
        />
        <VoiceInputButton language={language} onTranscript={(spoken) => setInput(spoken)} />
        <button
          type="button"
          disabled={sending || !input.trim()}
          onClick={() => askQuestion(input)}
          className="inline-flex items-center gap-1.5 rounded-xl bg-teal-600 px-5 py-3 text-sm font-semibold text-white hover:bg-teal-700 disabled:opacity-50"
        >
          {sending ? "Thinking..." : "Ask"}
          <Send className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
