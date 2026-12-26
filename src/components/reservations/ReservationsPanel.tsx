"use client";

import { useState } from "react";
import {
  BedDouble,
  Bus,
  CalendarClock,
  CheckCircle2,
  Compass,
  ExternalLink,
  Plane,
  Plus,
  Trash2,
  TrainFront,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { Badge, Button, Card, Input, Label, Select } from "@/components/ui/primitives";
import { formatDate, formatMoney, safeExternalUrl } from "@/lib/utils/format";

export type ReservationKind = "hotel" | "flight" | "train" | "bus" | "activity" | "other";
export type ReservationStatus =
  | "recommended"
  | "selected"
  | "booking_link"
  | "booking_initiated"
  | "booking_confirmed"
  | "booking_cancelled";

export interface ReservationRow {
  _id: string;
  kind: ReservationKind;
  title: string;
  provider: string;
  bookingReference?: string;
  status: ReservationStatus;
  checkInOrStart?: string;
  checkOutOrEnd?: string;
  cancellationDeadline?: string;
  amountPaid: number;
  currency: string;
  bookingUrl?: string;
  notes?: string;
  verificationSource?: string;
}

const KIND_META: Record<ReservationKind, { label: string; icon: typeof BedDouble }> = {
  hotel: { label: "Stay", icon: BedDouble },
  flight: { label: "Flight", icon: Plane },
  train: { label: "Train", icon: TrainFront },
  bus: { label: "Bus", icon: Bus },
  activity: { label: "Activity", icon: Compass },
  other: { label: "Other", icon: CalendarClock },
};

const STATUS_META: Record<
  ReservationStatus,
  { label: string; tone: "teal" | "gold" | "warn" | "danger" | "neutral" }
> = {
  recommended: { label: "Recommended", tone: "neutral" },
  selected: { label: "Selected", tone: "gold" },
  booking_link: { label: "Saved link", tone: "neutral" },
  booking_initiated: { label: "In progress", tone: "warn" },
  booking_confirmed: { label: "Confirmed", tone: "teal" },
  booking_cancelled: { label: "Cancelled", tone: "danger" },
};

export function ReservationsPanel({
  tripId,
  defaultCurrency,
  initialReservations,
  onChanged,
}: {
  tripId: string;
  defaultCurrency: string;
  initialReservations: ReservationRow[];
  onChanged: () => void;
}) {
  const [items, setItems] = useState<ReservationRow[]>(initialReservations);
  const [showForm, setShowForm] = useState(initialReservations.length === 0);
  const [saving, setSaving] = useState(false);

  const [kind, setKind] = useState<ReservationKind>("hotel");
  const [title, setTitle] = useState("");
  const [provider, setProvider] = useState("");
  const [bookingReference, setBookingReference] = useState("");
  const [status, setStatus] = useState<ReservationStatus>("booking_confirmed");
  const [checkInOrStart, setCheckInOrStart] = useState("");
  const [checkOutOrEnd, setCheckOutOrEnd] = useState("");
  const [cancellationDeadline, setCancellationDeadline] = useState("");
  const [amountPaid, setAmountPaid] = useState("");
  const [currency, setCurrency] = useState(defaultCurrency || "INR");
  const [bookingUrl, setBookingUrl] = useState("");
  const [notes, setNotes] = useState("");

  const confirmedPaid = items
    .filter((r) => r.status === "booking_confirmed" && r.currency === defaultCurrency && r.amountPaid > 0)
    .reduce((sum, r) => sum + r.amountPaid, 0);

  async function addReservation(e: React.FormEvent) {
    e.preventDefault();
    if (title.trim().length < 2 || provider.trim().length < 2) {
      toast.error("Please enter both a booking title and provider name.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`/api/trips/${tripId}/reservations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          title: title.trim(),
          provider: provider.trim(),
          bookingReference: bookingReference.trim() || undefined,
          status,
          checkInOrStart: checkInOrStart.trim() || undefined,
          checkOutOrEnd: checkOutOrEnd.trim() || undefined,
          cancellationDeadline: cancellationDeadline.trim() || undefined,
          amountPaid: Number(amountPaid) || 0,
          currency,
          bookingUrl: bookingUrl.trim() || undefined,
          notes: notes.trim() || undefined,
        }),
      });
      const json = (await res.json().catch(() => ({}))) as { reservation?: ReservationRow; error?: string };
      if (!res.ok || !json.reservation) throw new Error(json.error || "Could not save reservation.");
      const created: ReservationRow = { ...json.reservation, _id: String(json.reservation._id) };
      setItems((prev) => [created, ...prev]);
      setTitle("");
      setProvider("");
      setBookingReference("");
      setAmountPaid("");
      setBookingUrl("");
      setNotes("");
      setCheckInOrStart("");
      setCheckOutOrEnd("");
      setCancellationDeadline("");
      setShowForm(false);
      toast.success("Reservation recorded as user-reported.");
      onChanged();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save reservation.");
    } finally {
      setSaving(false);
    }
  }

  async function updateStatus(id: string, nextStatus: ReservationStatus) {
    const res = await fetch(`/api/trips/${tripId}/reservations`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status: nextStatus }),
    });
    if (!res.ok) {
      toast.error("Could not update status.");
      return;
    }
    setItems((prev) => prev.map((it) => (it._id === id ? { ...it, status: nextStatus } : it)));
    toast.success("Reservation updated.");
    onChanged();
  }

  async function removeItem(id: string) {
    const res = await fetch(`/api/trips/${tripId}/reservations?id=${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      toast.error("Could not delete reservation.");
      return;
    }
    setItems((prev) => prev.filter((it) => it._id !== id));
    toast.success("Reservation removed.");
    onChanged();
  }

  return (
    <div className="space-y-5">
      <Card className="p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-terracotta">
              Booking Tracker
            </p>
            <h2 className="mt-1 font-serif text-2xl text-ink">Your Reservations</h2>
            <p className="mt-1 max-w-2xl text-xs leading-relaxed text-muted">
              Track stays, flights, trains, buses, and tickets booked externally. Entries you add here are labeled{" "}
              <strong className="text-ink">User-reported</strong> and are automatically deducted from your remaining
              spend without lowering your full trip cost. Never enter card numbers or CVV codes.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            {confirmedPaid > 0 && (
              <div className="rounded-xl border border-sage/25 bg-sage-soft px-3.5 py-2 text-right">
                <p className="font-mono text-[10px] uppercase tracking-[0.08em] text-sage">Recorded Paid</p>
                <p className="font-serif text-xl tabular-nums text-ink">
                  {formatMoney(confirmedPaid, defaultCurrency)}
                </p>
              </div>
            )}
            <Button variant={showForm ? "outline" : "teal"} size="sm" onClick={() => setShowForm((s) => !s)}>
              <Plus className="h-3.5 w-3.5" /> {showForm ? "Hide form" : "Add reservation"}
            </Button>
          </div>
        </div>

        {showForm && (
          <form onSubmit={addReservation} className="mt-5 grid gap-3.5 rounded-2xl border border-border bg-canvas/70 p-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <Label htmlFor="res-kind">Category</Label>
              <Select id="res-kind" value={kind} onChange={(e) => setKind(e.target.value as ReservationKind)}>
                <option value="hotel">Hotel / Stay</option>
                <option value="flight">Flight</option>
                <option value="train">Train</option>
                <option value="bus">Bus</option>
                <option value="activity">Activity / Ticket</option>
                <option value="other">Other</option>
              </Select>
            </div>
            <div>
              <Label htmlFor="res-title">Booking title *</Label>
              <Input id="res-title" placeholder="e.g. Radisson Blu Resort Goa" value={title} onChange={(e) => setTitle(e.target.value)} required />
            </div>
            <div>
              <Label htmlFor="res-provider">Provider *</Label>
              <Input id="res-provider" placeholder="e.g. Booking.com / IRCTC / IndiGo" value={provider} onChange={(e) => setProvider(e.target.value)} required />
            </div>
            <div>
              <Label htmlFor="res-ref">Confirmation / PNR</Label>
              <Input id="res-ref" placeholder="Optional reference code" value={bookingReference} onChange={(e) => setBookingReference(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="res-status">Status</Label>
              <Select id="res-status" value={status} onChange={(e) => setStatus(e.target.value as ReservationStatus)}>
                <option value="booking_confirmed">Confirmed (booked)</option>
                <option value="booking_initiated">In progress</option>
                <option value="booking_link">Saved booking link</option>
                <option value="selected">Selected option</option>
                <option value="booking_cancelled">Cancelled</option>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <Label htmlFor="res-amt">Amount paid</Label>
                <Input id="res-amt" type="number" min={0} step="1" placeholder="0" value={amountPaid} onChange={(e) => setAmountPaid(e.target.value)} />
              </div>
              <div>
                <Label htmlFor="res-cur">Currency</Label>
                <Select id="res-cur" value={currency} onChange={(e) => setCurrency(e.target.value)}>
                  {["INR", "USD", "EUR", "GBP", "AED", "JPY", "SGD", "AUD", "CAD"].map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </Select>
              </div>
            </div>
            <div>
              <Label htmlFor="res-in">Check-in / Departure</Label>
              <Input id="res-in" type="date" value={checkInOrStart} onChange={(e) => setCheckInOrStart(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="res-out">Check-out / Arrival</Label>
              <Input id="res-out" type="date" value={checkOutOrEnd} onChange={(e) => setCheckOutOrEnd(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="res-cancel">Free cancellation deadline</Label>
              <Input id="res-cancel" type="date" value={cancellationDeadline} onChange={(e) => setCancellationDeadline(e.target.value)} />
            </div>
            <div className="sm:col-span-2">
              <Label htmlFor="res-url">Provider booking page URL (optional)</Label>
              <Input id="res-url" type="url" placeholder="https://..." value={bookingUrl} onChange={(e) => setBookingUrl(e.target.value)} />
            </div>
            <div>
              <Label htmlFor="res-notes">Short note</Label>
              <Input id="res-notes" placeholder="e.g. Early check-in requested" value={notes} onChange={(e) => setNotes(e.target.value)} />
            </div>
            <div className="flex items-center justify-end gap-2 sm:col-span-2 lg:col-span-3">
              <Button type="button" variant="ghost" size="sm" onClick={() => setShowForm(false)}>Cancel</Button>
              <Button type="submit" variant="teal" size="sm" disabled={saving}>
                {saving ? "Saving…" : "Save reservation"}
              </Button>
            </div>
          </form>
        )}
      </Card>

      {items.length === 0 ? (
        <Card className="p-8 text-center">
          <CalendarClock className="mx-auto h-7 w-7 text-muted" />
          <p className="mt-2 font-serif text-xl text-ink">No reservations recorded yet</p>
          <p className="mx-auto mt-1 max-w-md text-xs text-muted">
            Once you book a stay, train, flight, or activity externally, add it above to keep confirmation codes,
            cancellation deadlines, and paid amounts organized in one place.
          </p>
        </Card>
      ) : (
        <div className="grid gap-3.5 md:grid-cols-2">
          {items.map((item) => {
            const k = KIND_META[item.kind] ?? KIND_META.other;
            const s = STATUS_META[item.status] ?? STATUS_META.selected;
            const Icon = k.icon;
            const safeUrl = safeExternalUrl(item.bookingUrl);
            return (
              <Card key={item._id} className="flex flex-col justify-between gap-3 p-5">
                <div>
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border bg-sand/70 text-ink">
                        <Icon className="h-4 w-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h3 className="text-sm font-semibold text-ink">{item.title}</h3>
                          <Badge tone={s.tone}>{s.label}</Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-muted">
                          {k.label} · {item.provider}
                          {item.bookingReference ? ` · Ref: ${item.bookingReference}` : ""}
                        </p>
                      </div>
                    </div>
                    <Badge tone="neutral" className="shrink-0 text-[10px]">User-reported</Badge>
                  </div>

                  <dl className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-canvas/70 p-3 text-xs">
                    <div>
                      <dt className="text-[10px] uppercase tracking-wider text-muted">Dates</dt>
                      <dd className="font-medium text-ink">
                        {item.checkInOrStart ? formatDate(item.checkInOrStart) : "—"}
                        {item.checkOutOrEnd ? ` → ${formatDate(item.checkOutOrEnd)}` : ""}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[10px] uppercase tracking-wider text-muted">Amount Paid</dt>
                      <dd className="font-semibold tabular-nums text-ink">
                        {item.amountPaid > 0 ? formatMoney(item.amountPaid, item.currency) : "Not recorded"}
                      </dd>
                    </div>
                    {item.cancellationDeadline && (
                      <div className="col-span-2">
                        <dt className="text-[10px] uppercase tracking-wider text-muted">Cancellation Deadline</dt>
                        <dd className="font-medium text-[#8a4f16]">{formatDate(item.cancellationDeadline)}</dd>
                      </div>
                    )}
                  </dl>
                  {item.notes && <p className="mt-2 text-xs text-muted">{item.notes}</p>}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {item.status !== "booking_confirmed" && (
                      <Button variant="ghost" size="sm" onClick={() => updateStatus(item._id, "booking_confirmed")}>
                        <CheckCircle2 className="h-3.5 w-3.5 text-sage" /> Mark confirmed
                      </Button>
                    )}
                    {item.status !== "booking_cancelled" && (
                      <Button variant="ghost" size="sm" onClick={() => updateStatus(item._id, "booking_cancelled")}>
                        <XCircle className="h-3.5 w-3.5 text-muted" /> Cancel
                      </Button>
                    )}
                    {safeUrl && (
                      <a
                        href={safeUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2 text-xs font-medium text-terracotta hover:underline"
                      >
                        Booking page <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                  <button
                    type="button"
                    aria-label={`Remove ${item.title}`}
                    onClick={() => removeItem(item._id)}
                    className="rounded-lg p-1.5 text-muted hover:bg-red-50 hover:text-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
