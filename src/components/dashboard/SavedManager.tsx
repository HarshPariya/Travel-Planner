"use client";

import { useState } from "react";
import Link from "next/link";
import { ArrowUpRight, Bookmark, ExternalLink, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { formatMoney, safeExternalUrl } from "@/lib/utils/format";

export interface SavedPlaceItem {
  _id: string;
  kind: string;
  title: string;
  location: string;
  sourceUrl?: string;
  priceHint?: number;
  currency?: string;
}

export function SavedManager({ initialItems }: { initialItems: SavedPlaceItem[] }) {
  const [items, setItems] = useState(initialItems);

  async function remove(id: string) {
    const res = await fetch(`/api/saved?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    if (res.ok) {
      setItems((prev) => prev.filter((x) => x._id !== id));
      toast.success("Removed from saved places.");
    } else {
      toast.error("Failed to remove item.");
    }
  }

  if (!items.length) {
    return (
      <Card className="p-10 text-center">
        <Bookmark className="mx-auto h-8 w-8 text-gold" />
        <p className="mt-3 text-base font-semibold text-navy">No saved destinations or hotels yet</p>
        <p className="mt-1 text-sm text-muted">Save places from any trip results dashboard to compare them here.</p>
      </Card>
    );
  }

  return (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((item) => {
        const href = safeExternalUrl(item.sourceUrl);
        return (
          <Card key={item._id} className="flex flex-col justify-between p-5">
            <div>
              <Badge tone="navy" className="capitalize">{item.kind}</Badge>
              <h3 className="mt-2.5 text-base font-semibold text-navy">{item.title}</h3>
              <p className="mt-1 text-xs text-muted">{item.location}</p>
              {item.priceHint ? (
                <p className="mt-2 text-sm font-semibold tabular-nums text-teal">
                  {formatMoney(item.priceHint, item.currency)}
                </p>
              ) : null}
            </div>
            <div className="mt-4 flex items-center justify-between gap-2 border-t border-border pt-3">
              <div className="flex items-center gap-3">
                {href ? (
                  <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-xs font-medium text-terracotta hover:underline">
                    View listing <ExternalLink className="h-3 w-3" />
                  </a>
                ) : (
                  <span className="text-xs text-muted">Saved note</span>
                )}
                <Link
                  href={`/dashboard/trips/new?dest=${encodeURIComponent(item.location || item.title)}`}
                  className="inline-flex items-center gap-0.5 text-xs font-medium text-ink hover:text-terracotta"
                >
                  Plan trip <ArrowUpRight className="h-3 w-3" />
                </Link>
              </div>
              <Button variant="ghost" size="sm" onClick={() => remove(item._id)} aria-label={`Remove ${item.title}`}>
                <Trash2 className="h-3.5 w-3.5 text-red-600" />
              </Button>
            </div>
          </Card>
        );
      })}
    </div>
  );
}
