"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";

export function DeleteTripButton({ tripId, title }: { tripId: string; title: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function onDelete(e: React.MouseEvent) {
    e.preventDefault();
    e.stopPropagation();
    if (!window.confirm(`Delete "${title}" permanently?`)) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/trips/${tripId}`, { method: "DELETE" });
      if (!res.ok) throw new Error();
      toast.success("Trip deleted.");
      router.refresh();
    } catch {
      toast.error("Could not delete trip.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      disabled={busy}
      aria-label={`Delete ${title}`}
      onClick={onDelete}
      className="inline-flex h-8 w-8 items-center justify-center rounded-full text-muted transition-colors hover:bg-[#fceaea] hover:text-[#8c2626] disabled:opacity-40"
    >
      <Trash2 className="h-3.5 w-3.5" />
    </button>
  );
}
