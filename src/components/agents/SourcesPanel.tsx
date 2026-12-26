import { ExternalLink, Globe } from "lucide-react";
import type { SourceRef } from "@/ai/schemas/plan";
import { Badge, Card, VerificationBadge } from "@/components/ui/primitives";
import { displayProvider, formatDate, safeExternalUrl } from "@/lib/utils/format";

export function SourcesPanel({ sources, limitations }: { sources: SourceRef[]; limitations: string[] }) {
  return (
    <div className="space-y-5">
      {limitations.length > 0 && (
        <Card className="border-[#edd0a8] bg-[#fdf3e7] p-4 text-xs text-[#704114]">
          <p className="font-semibold text-[#5f350c]">Booking &amp; verification notes</p>
          <ul className="mt-1.5 list-disc space-y-1 pl-4">
            {limitations.map((l) => <li key={l}>{l}</li>)}
          </ul>
        </Card>
      )}

      {!sources.length ? (
        <Card className="p-8 text-center text-sm text-muted">
          No external source links were gathered for this trip yet. Refresh the plan to gather websites.
        </Card>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {sources.map((src) => {
            const safeUrl = safeExternalUrl(src.url);
            const siteName = displayProvider(src.provider, src.url);
            return (
              <Card key={src.id} className="flex flex-col justify-between p-4">
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-ink">
                      <Globe className="h-3.5 w-3.5 text-terracotta" /> {src.domain || siteName}
                    </span>
                    <VerificationBadge status={src.status} />
                  </div>
                  <h3 className="mt-2 text-sm font-semibold text-ink">{src.title}</h3>
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    <Badge tone="neutral" className="capitalize">{src.category}</Badge>
                    {siteName.toLowerCase() !== (src.domain ?? "").toLowerCase() && (
                      <Badge tone="navy">{siteName}</Badge>
                    )}
                  </div>
                </div>
                <div className="mt-3 flex items-center justify-between border-t border-border pt-2.5 text-xs text-muted">
                  <span>Checked {formatDate(src.retrievedAt)}</span>
                  {safeUrl && (
                    <a href={safeUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-medium text-terracotta hover:underline">
                      Visit website <ExternalLink className="h-3 w-3" />
                    </a>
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
