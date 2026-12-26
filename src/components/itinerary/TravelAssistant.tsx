"use client";

import { useEffect, useRef, useState } from "react";
import { History, Loader2, RotateCcw, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, Input } from "@/components/ui/primitives";
import { formatDate } from "@/lib/utils/format";

export interface ChatRow {
  _id?: string;
  role: "user" | "assistant";
  content: string;
  appliedVersion?: number;
  scopedAgents?: string[];
}

export interface VersionRow {
  version: number;
  label: string;
  createdAt: string;
}

const QUICK_PROMPTS = [
  "Show more restaurants near my hotel",
  "Make my itinerary better with a proper plan",
  "Make my trip cheaper",
  "Upgrade to a luxury trip",
];

export function TravelAssistant({
  tripId,
  initialMessages,
  versions,
  onMutated,
}: {
  tripId: string;
  initialMessages: ChatRow[];
  versions: VersionRow[];
  onMutated: () => void;
}) {
  const [messages, setMessages] = useState<ChatRow[]>(initialMessages);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const scrollBoxRef = useRef<HTMLDivElement | null>(null);

  // Auto-scroll to latest message or typing bubble so replies are never hidden below the fold
  useEffect(() => {
    const el = scrollBoxRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, sending]);

  async function send(text: string) {
    const clean = text.trim();
    if (clean.length < 2 || sending) return;
    setSending(true);
    setInput("");
    setMessages((prev) => [...prev, { role: "user", content: clean }]);
    try {
      const res = await fetch(`/api/trips/${tripId}/chat`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message: clean }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        reply?: string;
        error?: string;
        appliedVersion?: number | null;
        scopedAgents?: string[];
      };
      if (!res.ok) throw new Error(json.error || "Could not get a reply right now.");
      const replyText =
        json.reply?.trim() || "I couldn't compose a reply right now. Please try again in a moment.";
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: replyText,
          appliedVersion: json.appliedVersion ?? undefined,
          scopedAgents: json.scopedAgents,
        },
      ]);
      if (json.appliedVersion) {
        toast.success(`Updated plan saved as v${json.appliedVersion}`);
        onMutated();
      }
    } catch (err) {
      const errText = err instanceof Error ? err.message : "Assistant is temporarily unavailable.";
      setMessages((prev) => [
        ...prev,
        { role: "assistant", content: `Sorry — ${errText} Please try again.` },
      ]);
      toast.error(errText);
    } finally {
      setSending(false);
    }
  }

  async function restore(version: number) {
    const res = await fetch(`/api/trips/${tripId}/versions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ version }),
    });
    if (res.ok) {
      toast.success(`Restored version v${version}`);
      onMutated();
    } else {
      toast.error("Could not restore version.");
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-3">
      <Card className="flex flex-col p-5 lg:col-span-2">
        <div className="mb-3 flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-terracotta" />
          <h3 className="font-serif text-xl text-ink">Travel Concierge</h3>
        </div>
        <div className="flex flex-wrap gap-1.5 pb-3">
          {QUICK_PROMPTS.map((p) => (
            <button
              key={p}
              type="button"
              disabled={sending}
              onClick={() => send(p)}
              className="rounded-full border border-border bg-canvas px-3 py-1 text-xs text-ink transition-colors hover:border-terracotta disabled:opacity-50"
            >
              {p}
            </button>
          ))}
        </div>

        <div
          ref={scrollBoxRef}
          className="max-h-[420px] min-h-60 flex-1 space-y-3 overflow-y-auto rounded-xl border border-border bg-canvas/50 p-3.5"
        >
          {messages.length === 0 ? (
            <p className="text-xs text-muted">
              Ask to improve your itinerary, adjust your budget, add a city, or ask local tips. Updates save as a new version so you can always restore an earlier plan.
            </p>
          ) : (
            messages.map((m, i) => (
              <div key={m._id ?? i} className={`flex ${m.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] whitespace-pre-line rounded-2xl px-4 py-2.5 text-sm leading-relaxed ${
                    m.role === "user" ? "bg-obsidian text-white" : "border border-border bg-surface text-ink"
                  }`}
                >
                  <p>{m.content}</p>
                  {m.appliedVersion ? (
                    <Badge tone="teal" className="mt-2">Updated → v{m.appliedVersion}</Badge>
                  ) : null}
                </div>
              </div>
            ))
          )}

          {sending && (
            <div className="flex justify-start" aria-live="polite">
              <div className="inline-flex items-center gap-2 rounded-2xl border border-border bg-surface px-4 py-2.5 text-xs text-muted">
                <Loader2 className="spinner-always h-3.5 w-3.5 text-terracotta" />
                Updating your travel plan &amp; writing reply…
              </div>
            </div>
          )}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="mt-3 flex gap-2"
        >
          <Input
            placeholder="e.g. Make my itinerary better, lower the budget, or add a sunset spot…"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            disabled={sending}
          />
          <Button type="submit" variant="teal" disabled={sending || input.trim().length < 2}>
            {sending ? <Loader2 className="spinner-always h-4 w-4" /> : <Send className="h-4 w-4" />}
          </Button>
        </form>
      </Card>

      <Card className="p-5">
        <h3 className="flex items-center gap-2 text-sm font-semibold text-ink">
          <History className="h-4 w-4 text-terracotta" /> Version History
        </h3>
        <ul className="mt-3 space-y-2 text-xs">
          {versions.length === 0 ? (
            <li className="text-muted">Versions appear after the first plan completes.</li>
          ) : (
            versions.map((v, idx) => (
              <li key={v.version} className="flex items-center justify-between gap-2 rounded-xl border border-border p-2.5">
                <div className="min-w-0">
                  <p className="font-semibold text-ink">v{v.version} · {v.label}</p>
                  <p className="text-muted">{formatDate(v.createdAt)}</p>
                </div>
                {idx > 0 ? (
                  <Button variant="ghost" size="sm" onClick={() => restore(v.version)}>
                    <RotateCcw className="h-3.5 w-3.5" /> Restore
                  </Button>
                ) : (
                  <Badge tone="teal">Active</Badge>
                )}
              </li>
            ))
          )}
        </ul>
      </Card>
    </div>
  );
}
