import React, { useState } from "react";
import { Mic, MicOff } from "lucide-react";
import { SPEECH_LOCALES } from "../i18n/translations";

export function VoiceInputButton({ language, onTranscript }) {
  const [listening, setListening] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const handleToggle = () => {
    setErrorMsg("");
    const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;

    if (!SpeechRec) {
      setErrorMsg("Voice input requires Chrome or Edge browser support.");
      return;
    }

    if (listening) {
      setListening(false);
      return;
    }

    const recognition = new SpeechRec();
    recognition.lang = SPEECH_LOCALES[language] || "en-IN";
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    recognition.onresult = (event) => {
      const transcript = event.results?.[0]?.[0]?.transcript || "";
      if (transcript.trim()) {
        onTranscript(transcript.trim());
      }
      setListening(false);
    };

    recognition.onerror = () => {
      setListening(false);
      setErrorMsg("Could not capture voice. Please type or retry.");
    };

    recognition.onend = () => {
      setListening(false);
    };

    setListening(true);
    recognition.start();
  };

  return (
    <div className="inline-flex flex-col items-end">
      <button
        type="button"
        onClick={handleToggle}
        className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-medium transition ${
          listening
            ? "border-rose-300 bg-rose-50 text-rose-700 animate-pulse"
            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
        }`}
        title="Speak your symptoms using microphone"
      >
        {listening ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5 text-teal-600" />}
        {listening ? "Listening..." : "Voice Input"}
      </button>
      {errorMsg && <span className="mt-1 text-[11px] text-amber-700">{errorMsg}</span>}
    </div>
  );
}
