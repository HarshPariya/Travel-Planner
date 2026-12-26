"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/primitives";

export function MarkAllReadButton({ unreadCount }: { unreadCount: number }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);

  async function handleMarkAll() {
    setLoading(true);
    try {
      const res = await fetch("/api/notifications", { method: "PATCH" });
      if (!res.ok) throw new Error("Failed");
      toast.success("All notifications marked as read.");
      router.refresh();
    } catch {
      toast.error("Could not update notifications right now.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <Button variant="outline" size="sm" onClick={handleMarkAll} disabled={unreadCount === 0 || loading}>
      <CheckCheck className="h-3.5 w-3.5" />
      {loading ? "Updating…" : unreadCount > 0 ? `Mark all as read (${unreadCount})` : "All caught up"}
    </Button>
  );
}
