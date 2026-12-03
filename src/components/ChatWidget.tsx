import { useState, useEffect, useRef, useCallback, type FormEvent } from "react";

// ── Types ──────────────────────────────────────────────────────────────────
interface WsClientMessage {
  type: "text" | "image" | "audio" | "video" | "document";
  content?: string;
  data?: string;
  mimetype?: string;
  fileName?: string;
  caption?: string;
}

interface WsServerMessage {
  type:
    | "connected"
    | "text"
    | "image"
    | "audio"
    | "video"
    | "document"
    | "typing_start"
    | "typing_stop"
    | "error";
  content?: string;
  sessionId?: string;
  url?: string;
  caption?: string;
  fileName?: string;
  timestamp: string;
}

interface ChatMessage {
  id: string;
  sender: "user" | "agent";
  type: WsServerMessage["type"];
  content?: string;
  url?: string;
  caption?: string;
  fileName?: string;
  timestamp: string;
  previewUrl?: string; // local preview for user-sent media
}

// ── Helpers ────────────────────────────────────────────────────────────────
function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve((reader.result as string).split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function uid() {
  return Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
}

const ACCEPTED_TYPES: Record<string, { mimes: string[]; maxMB: number; wsType: WsClientMessage["type"] }> = {
  image: { mimes: ["image/png", "image/jpeg", "image/webp", "image/gif"], maxMB: 5, wsType: "image" },
  audio: { mimes: ["audio/webm", "audio/ogg", "audio/mp3", "audio/mpeg"], maxMB: 10, wsType: "audio" },
  video: { mimes: ["video/mp4", "video/webm"], maxMB: 25, wsType: "video" },
  document: { mimes: ["application/pdf"], maxMB: 10, wsType: "document" },
};

function getFileCategory(mime: string) {
  for (const [cat, cfg] of Object.entries(ACCEPTED_TYPES)) {
    if (cfg.mimes.includes(mime)) return { category: cat, ...cfg };
  }
  return null;
}

const ALL_MIMES = Object.values(ACCEPTED_TYPES).flatMap((t) => t.mimes).join(",");

/** Render lightweight markdown: **bold**, newlines, and linkify URLs */
function renderMarkdown(text: string) {
  const escaped = text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

  return escaped
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(
      /(https?:\/\/[^\s<]+)/g,
      '<a href="$1" target="_blank" rel="noopener noreferrer" class="underline text-blue-400 hover:text-blue-300">$1</a>'
    )
    .replace(/\n/g, "<br />");
}

// ── Component ──────────────────────────────────────────────────────────────
export default function ChatWidget() {
  const WS_URL = import.meta.env.PUBLIC_CHAT_WS_URL as string;
  const TOKEN = import.meta.env.PUBLIC_CHAT_TOKEN as string;

  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [typing, setTyping] = useState(false);
  const [connected, setConnected] = useState(false);
  const [unread, setUnread] = useState(0);
  const [sending, setSending] = useState(false);
  const [recording, setRecording] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const retriesRef = useRef(0);
  const maxRetries = 5;
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout>>();

  // ── Auto-scroll ──
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, typing]);

  // ── Focus input when opening ──
  useEffect(() => {
    if (open && inputRef.current) {
      setTimeout(() => inputRef.current?.focus(), 300);
    }
  }, [open]);

  // ── WebSocket connect ──
  const connect = useCallback(() => {
    if (!WS_URL || !TOKEN) return;
    if (wsRef.current && wsRef.current.readyState <= 1) return; // already open/connecting

    const sessionId = sessionStorage.getItem("profuso_chat_session") || "";
    const url = `${WS_URL}?token=${TOKEN}${sessionId ? `&sessionId=${sessionId}` : ""}`;
    const ws = new WebSocket(url);
    wsRef.current = ws;

    ws.onopen = () => {
      setConnected(true);
      retriesRef.current = 0;
    };

    ws.onmessage = (ev) => {
      try {
        const msg: WsServerMessage = JSON.parse(ev.data);

        if (msg.type === "connected") {
          if (msg.sessionId) sessionStorage.setItem("profuso_chat_session", msg.sessionId);
          // Show welcome as agent message
          setMessages((prev) => [
            ...prev,
            { id: uid(), sender: "agent", type: "text", content: msg.content, timestamp: msg.timestamp },
          ]);
          if (!open) setUnread((u) => u + 1);
          setSending(false);
          return;
        }

        if (msg.type === "typing_start") {
          setTyping(true);
          return;
        }
        if (msg.type === "typing_stop") {
          setTyping(false);
          return;
        }

        if (msg.type === "error") {
          setMessages((prev) => [
            ...prev,
            { id: uid(), sender: "agent", type: "error", content: msg.content, timestamp: msg.timestamp },
          ]);
          setSending(false);
          return;
        }

        // Normal message from agent
        setTyping(false);
        setSending(false);
        const chatMsg: ChatMessage = {
          id: uid(),
          sender: "agent",
          type: msg.type,
          content: msg.content,
          url: msg.url,
          caption: msg.caption,
          fileName: msg.fileName,
          timestamp: msg.timestamp,
        };
        setMessages((prev) => [...prev, chatMsg]);
        if (!open) setUnread((u) => u + 1);
      } catch { /* ignore malformed */ }
    };

    ws.onclose = (ev) => {
      setConnected(false);
      setTyping(false);
      // Don't reconnect on auth error
      if (ev.code === 4001) return;
      // Exponential backoff
      if (retriesRef.current < maxRetries) {
        const delay = Math.pow(2, retriesRef.current + 1) * 1000;
        retriesRef.current++;
        reconnectTimerRef.current = setTimeout(connect, delay);
      }
    };

    ws.onerror = () => {
      // onclose will handle reconnect
    };
  }, [WS_URL, TOKEN, open]);

  // ── Connect when panel opens, disconnect on close ──
  useEffect(() => {
    if (open) {
      setUnread(0);
      connect();
    } else {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
    }
    return () => {
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
    };
  }, [open, connect]);

  // ── Send helpers ──
  function send(msg: WsClientMessage) {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(msg));
      setSending(true);
    }
  }

  function handleSendText(e?: FormEvent) {
    e?.preventDefault();
    const text = input.trim();
    if (!text || !connected) return;
    setMessages((prev) => [
      ...prev,
      { id: uid(), sender: "user", type: "text", content: text, timestamp: new Date().toISOString() },
    ]);
    send({ type: "text", content: text });
    setInput("");
    if (inputRef.current) {
      inputRef.current.style.height = "auto";
    }
  }

  // ── File attach ──
  async function handleFileSelect(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = "";

    const info = getFileCategory(file.type);
    if (!info) {
      alert("Tipo de archivo no soportado.");
      return;
    }
    if (file.size > info.maxMB * 1024 * 1024) {
      alert(`El archivo excede el límite de ${info.maxMB} MB.`);
      return;
    }

    const data = await fileToBase64(file);
    const previewUrl = info.category === "image" ? URL.createObjectURL(file) : undefined;

    const chatMsg: ChatMessage = {
      id: uid(),
      sender: "user",
      type: info.wsType,
      fileName: file.name,
      timestamp: new Date().toISOString(),
      previewUrl,
    };
    setMessages((prev) => [...prev, chatMsg]);

    send({
      type: info.wsType,
      data,
      mimetype: file.type,
      fileName: file.name,
    });
  }

  // ── Audio recording ──
  async function toggleRecording() {
    if (recording) {
      // Stop
      mediaRecorderRef.current?.stop();
      mediaRecorderRef.current?.stream.getTracks().forEach((t) => t.stop());
      setRecording(false);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mr = new MediaRecorder(stream, { mimeType: "audio/webm" });
      audioChunksRef.current = [];
      mr.ondataavailable = (e) => audioChunksRef.current.push(e.data);
      mr.onstop = async () => {
        const blob = new Blob(audioChunksRef.current, { type: "audio/webm" });
        const reader = new FileReader();
        reader.onload = () => {
          const base64 = (reader.result as string).split(",")[1];
          setMessages((prev) => [
            ...prev,
            { id: uid(), sender: "user", type: "audio", timestamp: new Date().toISOString() },
          ]);
          send({ type: "audio", data: base64, mimetype: "audio/webm" });
        };
        reader.readAsDataURL(blob);
      };
      mediaRecorderRef.current = mr;
      mr.start();
      setRecording(true);
    } catch {
      alert("No se pudo acceder al micrófono.");
    }
  }

  // ── Auto-resize textarea ──
  function handleInputChange(e: React.ChangeEvent<HTMLTextAreaElement>) {
    setInput(e.target.value);
    const el = e.target;
    el.style.height = "auto";
    el.style.height = Math.min(el.scrollHeight, 120) + "px";
  }

  // ── Render a single message ──
  function renderMessage(msg: ChatMessage) {
    const isUser = msg.sender === "user";

    // Media rendering
    if (msg.type === "image") {
      const src = msg.url || msg.previewUrl;
      return (
        <div>
          {src && <img src={src} alt={msg.caption || "Imagen"} className="max-w-full rounded-lg max-h-48 object-cover" />}
          {msg.caption && <p className="text-xs mt-1 opacity-80">{msg.caption}</p>}
          {!src && msg.fileName && <p className="text-sm italic opacity-70">📷 {msg.fileName}</p>}
        </div>
      );
    }

    if (msg.type === "audio") {
      return msg.url ? (
        <audio controls src={msg.url} className="max-w-full" />
      ) : (
        <p className="text-sm italic opacity-70">🎤 Nota de voz enviada</p>
      );
    }

    if (msg.type === "video") {
      return msg.url ? (
        <div>
          <video controls src={msg.url} className="max-w-full rounded-lg max-h-48" />
          {msg.caption && <p className="text-xs mt-1 opacity-80">{msg.caption}</p>}
        </div>
      ) : (
        <p className="text-sm italic opacity-70">🎬 Video enviado</p>
      );
    }

    if (msg.type === "document") {
      const name = msg.fileName || "Documento";
      return msg.url ? (
        <a href={msg.url} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 underline">
          <span>📄</span> {name}
        </a>
      ) : (
        <p className="text-sm italic opacity-70">📄 {name} enviado</p>
      );
    }

    if (msg.type === "error") {
      return <p className="text-red-400 text-sm">{msg.content || "Error desconocido"}</p>;
    }

    // Text
    return (
      <div
        className="text-sm leading-relaxed whitespace-pre-wrap break-words"
        dangerouslySetInnerHTML={{ __html: renderMarkdown(msg.content || "") }}
      />
    );
  }

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <>
      {/* Floating bubble */}
      {!open && (
        <button
          onClick={() => setOpen(true)}
          aria-label="Abrir chat"
          className="fixed bottom-6 right-6 z-50 w-14 h-14 rounded-full flex items-center justify-center shadow-lg transition-transform hover:scale-110 active:scale-95 cursor-pointer"
          style={{ backgroundColor: "#1B3A5C" }}
        >
          {/* Chat icon */}
          <svg className="w-7 h-7 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
            <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
          </svg>
          {/* Unread badge */}
          {unread > 0 && (
            <span
              className="absolute -top-1 -right-1 min-w-5 h-5 rounded-full text-white text-xs font-bold flex items-center justify-center px-1"
              style={{ backgroundColor: "#F18F01" }}
            >
              {unread > 9 ? "9+" : unread}
            </span>
          )}
        </button>
      )}

      {/* Chat panel */}
      {open && (
        <div className="fixed inset-0 sm:inset-auto sm:bottom-6 sm:right-6 z-50 flex flex-col sm:w-[380px] sm:h-[520px] sm:rounded-2xl overflow-hidden shadow-2xl"
          style={{ border: "1px solid rgba(255,255,255,0.1)" }}
        >
          {/* Header */}
          <div
            className="flex items-center justify-between px-4 py-3 shrink-0"
            style={{ backgroundColor: "#1B3A5C" }}
          >
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center text-white font-bold text-sm">
                P
              </div>
              <div>
                <p className="text-white text-sm font-semibold leading-tight">Asistente Virtual</p>
                <p className="text-white/60 text-xs leading-tight">
                  {connected ? "En línea" : "Conectando..."}
                </p>
              </div>
            </div>
            <button
              onClick={() => setOpen(false)}
              aria-label="Cerrar chat"
              className="text-white/70 hover:text-white transition-colors p-1 cursor-pointer"
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Messages area */}
          <div ref={scrollRef} className="flex-1 overflow-y-auto px-4 py-3 space-y-3" style={{ backgroundColor: "#F5F7FA" }}>
            {messages.map((msg) => {
              const isUser = msg.sender === "user";
              return (
                <div key={msg.id} className={`flex ${isUser ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[80%] rounded-2xl px-3.5 py-2.5 shadow-sm ${
                      isUser
                        ? "rounded-br-md"
                        : "rounded-bl-md"
                    }`}
                    style={{
                      backgroundColor: isUser ? "#DCF0FF" : "#FFFFFF",
                      color: "#1A1A2E",
                    }}
                  >
                    {renderMessage(msg)}
                    <p className="text-[10px] mt-1 text-right" style={{ color: "#6B7280" }}>
                      {new Date(msg.timestamp).toLocaleTimeString("es-CO", { hour: "2-digit", minute: "2-digit" })}
                    </p>
                  </div>
                </div>
              );
            })}

            {/* Typing indicator */}
            {typing && (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-bl-md px-4 py-3 shadow-sm bg-white flex items-center gap-1">
                  <span className="w-2 h-2 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: "0ms" }} />
                  <span className="w-2 h-2 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: "150ms" }} />
                  <span className="w-2 h-2 rounded-full bg-gray-400 animate-bounce" style={{ animationDelay: "300ms" }} />
                </div>
              </div>
            )}
          </div>

          {/* Input area */}
          <div className="shrink-0 border-t px-3 py-2 flex items-end gap-2" style={{ backgroundColor: "#FFFFFF", borderColor: "#E5E7EB" }}>
            {/* Attach button */}
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Adjuntar archivo"
              className="p-2 rounded-full transition-colors cursor-pointer"
              style={{ color: "#6B7280" }}
              onMouseEnter={(e) => (e.currentTarget.style.color = "#2E86AB")}
              onMouseLeave={(e) => (e.currentTarget.style.color = "#6B7280")}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
              </svg>
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept={ALL_MIMES}
              className="hidden"
              onChange={handleFileSelect}
            />

            {/* Audio record button */}
            <button
              type="button"
              onClick={toggleRecording}
              aria-label={recording ? "Detener grabación" : "Grabar audio"}
              className={`p-2 rounded-full transition-colors cursor-pointer ${recording ? "text-red-500 animate-pulse" : ""}`}
              style={recording ? {} : { color: "#6B7280" }}
              onMouseEnter={(e) => { if (!recording) e.currentTarget.style.color = "#2E86AB"; }}
              onMouseLeave={(e) => { if (!recording) e.currentTarget.style.color = "#6B7280"; }}
            >
              <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M19 11a7 7 0 01-7 7m0 0a7 7 0 01-7-7m7 7v4m0 0H8m4 0h4m-4-8a3 3 0 01-3-3V5a3 3 0 116 0v6a3 3 0 01-3 3z" />
              </svg>
            </button>

            {/* Text input */}
            <form onSubmit={handleSendText} className="flex-1 flex items-end gap-2">
              <textarea
                ref={inputRef}
                value={input}
                onChange={handleInputChange}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey) {
                    e.preventDefault();
                    handleSendText();
                  }
                }}
                placeholder="Escribe un mensaje..."
                rows={1}
                className="flex-1 resize-none rounded-xl border px-3 py-2 text-sm outline-none transition-colors focus:border-blue-400"
                style={{
                  backgroundColor: "#F5F7FA",
                  borderColor: "#E5E7EB",
                  color: "#1A1A2E",
                  maxHeight: "120px",
                }}
              />

              {/* Send button */}
              <button
                type="submit"
                disabled={!input.trim() || !connected || sending}
                aria-label="Enviar mensaje"
                className="p-2 rounded-full text-white transition-all disabled:opacity-40 cursor-pointer disabled:cursor-not-allowed"
                style={{ backgroundColor: input.trim() && connected && !sending ? "#F18F01" : "#d1d5db" }}
              >
                <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 19l9 2-9-18-9 18 9-2zm0 0v-8" />
                </svg>
              </button>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
