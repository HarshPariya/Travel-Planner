import Link from "next/link";
import { Bell } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { connectDb } from "@/lib/db/mongoose";
import { Models } from "@/lib/db/models";
import { Badge, Card } from "@/components/ui/primitives";
import { MarkAllReadButton } from "@/components/dashboard/MarkAllReadButton";
import { formatDate } from "@/lib/utils/format";

export const dynamic = "force-dynamic";

function kindMeta(kind: string): { label: string; tone: "teal" | "warn" | "navy" } {
  if (kind === "success") return { label: "Ready", tone: "teal" };
  if (kind === "warning") return { label: "Needs review", tone: "warn" };
  return { label: "Update", tone: "navy" };
}

export default async function NotificationsPage() {
  const user = await requireUser();
  await connectDb();
  const notes = await Models.Notification.find({ userId: user.id }).sort({ createdAt: -1 }).limit(40).lean();
  const unreadCount = notes.filter((n) => !n.read).length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border pb-5">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-terracotta">Inbox</p>
          <h1 className="mt-1 font-serif text-3xl font-normal tracking-tight text-ink">Notifications</h1>
          <p className="mt-1 text-sm text-muted">Updates when your itineraries finish or need extra details.</p>
        </div>
        <MarkAllReadButton unreadCount={unreadCount} />
      </div>

      {!notes.length ? (
        <Card className="p-10 text-center">
          <Bell className="mx-auto h-8 w-8 text-terracotta/70" />
          <p className="mt-3 font-serif text-xl text-ink">Nothing here yet</p>
          <p className="mt-1 text-sm text-muted">You&apos;ll be notified as soon as a travel plan finishes or needs attention.</p>
        </Card>
      ) : (
        <div className="space-y-3">
          {notes.map((n) => {
            const meta = kindMeta(n.kind);
            return (
              <Card
                key={String(n._id)}
                className={`flex flex-wrap items-center justify-between gap-3 p-4 transition-colors ${
                  n.read ? "opacity-80" : "border-terracotta/35 bg-surface"
                }`}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {!n.read && (
                      <span
                        className="h-2 w-2 shrink-0 rounded-full bg-terracotta"
                        aria-label="Unread notification"
                      />
                    )}
                    <Badge tone={meta.tone}>{meta.label}</Badge>
                    <span className="text-sm font-semibold text-ink">{n.title}</span>
                  </div>
                  <p className="mt-1 text-sm text-muted">{n.body}</p>
                </div>
                <div className="flex items-center gap-3 text-xs text-muted">
                  <span>{formatDate(n.createdAt)}</span>
                  {n.href && (
                    <Link href={n.href} className="font-medium text-terracotta hover:underline">
                      Open →
                    </Link>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
