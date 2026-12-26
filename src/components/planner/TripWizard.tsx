"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useForm, type Resolver } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, Check, Info, MapPin, Plus, Sparkles, Trash2 } from "lucide-react";
import {
  ACCOMMODATION_TYPES,
  BUDGET_TIERS,
  COMPANION_TYPES,
  DEPARTURE_TIMES,
  INTEREST_OPTIONS,
  MEAL_TAGS,
  STAY_AMENITIES,
  TRANSPORT_MODES,
  TRAVEL_CLASSES,
  tripInputSchema,
  type TripInput,
} from "@/lib/validations/travel";
import { daysBetween } from "@/lib/utils/format";
import { Badge, Button, Card, Input, Label, Select, Textarea } from "@/components/ui/primitives";

const STEPS = [
  "Destination",
  "Dates",
  "Travelers",
  "Budget",
  "Stay",
  "Transport",
  "Places",
  "Review",
] as const;

const POPULAR_DESTINATIONS = [
  "Goa",
  "Jaipur",
  "Manali",
  "Leh",
  "Agra",
  "Varanasi",
  "Kyoto",
  "Bali",
] as const;

const CLASS_LABELS: Record<(typeof TRAVEL_CLASSES)[number], string> = {
  economy: "Economy",
  "premium-economy": "Premium Economy",
  business: "Business",
  first: "First Class",
  "train-ac-sleeper": "Train AC Sleeper",
  "train-chair-car": "Train Chair Car",
};

function tomorrowIso(offsetDays = 14) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

export function TripWizard({
  defaultCurrency = "INR",
  defaultOrigin = "",
  defaultTravelStyle = "balanced",
  defaultFoodPreferences = "",
  initialDestination = "",
}: {
  defaultCurrency?: string;
  defaultOrigin?: string;
  defaultTravelStyle?: "relaxed" | "balanced" | "fast-paced";
  defaultFoodPreferences?: string;
  initialDestination?: string;
}) {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [newDest, setNewDest] = useState("");
  const [newPlace, setNewPlace] = useState("");
  const [suggestedPlaces, setSuggestedPlaces] = useState<Array<{ name: string; city: string; category: string; whyVisit: string }>>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const submitLockRef = useRef(false);

  const form = useForm<TripInput>({
    resolver: zodResolver(tripInputSchema) as Resolver<TripInput>,
    mode: "onChange",
    defaultValues: {
      origin: defaultOrigin,
      destinations: initialDestination ? [initialDestination] : [],
      tripType: "round-trip",
      flexibleDestination: false,
      departureDate: tomorrowIso(14),
      returnDate: tomorrowIso(19),
      flexibleDates: false,
      adults: 2,
      children: 0,
      infants: 0,
      companionType: "couple",
      rooms: 1,
      roomSharingPreference: "private",
      budgetTier: "mid-range",
      budgetMode: "total",
      budgetAmount: defaultCurrency === "INR" ? 35000 : 2500,
      currency: defaultCurrency,
      budgetIncludes: { transportation: true, hotels: true, food: true, activities: true },
      accommodationType: "hotel",
      hasBookedHotel: false,
      bookedHotelName: "",
      starRatingPreference: 4,
      preferredArea: "",
      stayAmenities: [],
      transportPreferences: ["flight", "public-transit"],
      travelClass: "economy",
      departureTimePreference: "flexible",
      preferNonStop: false,
      interests: ["culture", "food"],
      mustVisitPlaces: [],
      foodPreferences: defaultFoodPreferences,
      travelStyle: defaultTravelStyle,
      specialRequirements: "",
    },
  });

  const vals = form.watch();
  const totalDays = daysBetween(vals.departureDate, vals.tripType === "one-way" ? null : vals.returnDate || null);

  function addDestinationValue(raw: string) {
    const clean = raw.trim();
    if (clean.length < 2) return;
    if (vals.destinations.length >= 6) return toast.warning("Maximum 6 destinations per trip.");
    if (!vals.destinations.includes(clean)) {
      form.setValue("destinations", [...vals.destinations, clean], { shouldValidate: true });
    }
  }

  function addDestination() {
    addDestinationValue(newDest);
    setNewDest("");
  }

  function toggleAmenity(amenity: string) {
    const cur = vals.stayAmenities ?? [];
    const next = cur.includes(amenity) ? cur.filter((x) => x !== amenity) : [...cur, amenity].slice(0, 10);
    form.setValue("stayAmenities", next, { shouldValidate: true });
  }

  function toggleTransport(value: TripInput["transportPreferences"][number]) {
    const cur = vals.transportPreferences;
    const next = cur.includes(value) ? cur.filter((x) => x !== value) : [...cur, value];
    if (next.length === 0) return toast.warning("Select at least one transport option.");
    form.setValue("transportPreferences", next, { shouldValidate: true });
  }

  function toggleInterest(value: TripInput["interests"][number]) {
    const cur = vals.interests;
    const next = cur.includes(value) ? cur.filter((x) => x !== value) : [...cur, value];
    if (next.length === 0) return toast.warning("Select at least one interest.");
    form.setValue("interests", next, { shouldValidate: true });
  }

  function toggleMealTag(tag: string) {
    const parts = (vals.foodPreferences ?? "")
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const exists = parts.some((p) => p.toLowerCase() === tag.toLowerCase());
    const next = exists ? parts.filter((p) => p.toLowerCase() !== tag.toLowerCase()) : [...parts, tag];
    form.setValue("foodPreferences", next.join(", ").slice(0, 240), { shouldValidate: true });
  }

  function togglePlace(name: string) {
    const cur = vals.mustVisitPlaces ?? [];
    const next = cur.includes(name) ? cur.filter((x) => x !== name) : [...cur, name].slice(0, 12);
    form.setValue("mustVisitPlaces", next, { shouldValidate: true });
  }

  function addCustomPlace() {
    const clean = newPlace.trim();
    if (clean.length < 2) return;
    const cur = vals.mustVisitPlaces ?? [];
    if (cur.length >= 12) return toast.warning("Maximum 12 must-visit places.");
    if (!cur.includes(clean)) form.setValue("mustVisitPlaces", [...cur, clean], { shouldValidate: true });
    setNewPlace("");
  }

  async function fetchPlaceSuggestions() {
    if (!vals.destinations.length) return toast.error("Add a destination in Step 1 first.");
    setLoadingSuggestions(true);
    try {
      const res = await fetch("/api/places/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ destinations: vals.destinations, interests: vals.interests }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Could not load suggestions");
      setSuggestedPlaces(json.places ?? []);
      if (!json.places?.length) toast.info("No suggestions returned right now.");
    } catch {
      toast.error("Could not fetch place suggestions right now.");
    } finally {
      setLoadingSuggestions(false);
    }
  }

  async function nextStep() {
    if (step === 0) {
      if (!vals.origin || vals.origin.trim().length < 2) {
        return form.setError("origin", { message: "Enter a starting city" });
      }
      if (vals.destinations.length === 0) {
        if (newDest.trim().length >= 2) {
          addDestination();
        } else {
          return toast.error("Add at least one destination before continuing.");
        }
      }
    }
    setStep((s) => Math.min(STEPS.length - 1, s + 1));
  }

  async function onSubmit(data: TripInput) {
    if (submitLockRef.current) return;
    submitLockRef.current = true;
    setSubmitting(true);
    try {
      const res = await fetch("/api/trips", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Failed to create trip");
      toast.success("Trip saved! Building your complete travel plan…");
      router.push(`/trips/${json.tripId}`);
    } catch (err) {
      submitLockRef.current = false;
      toast.error(err instanceof Error ? err.message : "Could not submit trip request.");
    } finally {
      setSubmitting(false);
    }
  }

  const foodTagsActive = new Set(
    (vals.foodPreferences ?? "")
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean),
  );

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-terracotta">Trip Builder</p>
        <h1 className="mt-1 font-serif text-3xl font-normal tracking-tight text-ink sm:text-4xl">Plan a new journey</h1>
        <p className="mt-1 text-sm text-muted">
          Step {step + 1} of {STEPS.length} — {STEPS[step]}
        </p>
      </div>

      {/* Stepper */}
      <ol aria-label="Trip planning progress" className="grid grid-cols-4 gap-2 lg:grid-cols-8">
        {STEPS.map((label, i) => (
          <li key={label} className="min-w-0">
            <button
              type="button"
              onClick={() => i <= step && setStep(i)}
              className={`flex min-h-9 w-full min-w-0 items-center justify-center overflow-hidden rounded-xl border px-2 py-2 text-center text-[11px] font-medium transition-colors ${
                i === step
                  ? "border-terracotta bg-terracotta text-white shadow-[0_1px_2px_rgba(196,93,58,0.28)]"
                  : i < step
                    ? "border-sage/30 bg-sage-soft text-sage"
                    : "border-border bg-surface text-muted"
              }`}
            >
              <span className="inline-flex min-w-0 items-center gap-1">
                {i < step ? <Check className="h-3 w-3 shrink-0" /> : <span className="shrink-0">{i + 1}.</span>}
                <span className="hidden truncate sm:inline">{label}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>

      <form onSubmit={form.handleSubmit(onSubmit)}>
        <Card className="p-5 sm:p-8">
          <AnimatePresence mode="wait">
            <motion.div
              key={step}
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={{ duration: 0.16 }}
              className="space-y-5"
            >
              {step === 0 && (
                <>
                  <div>
                    <Label htmlFor="origin">Starting city</Label>
                    <Input id="origin" {...form.register("origin")} placeholder="e.g. Ahmedabad, Mumbai, London" />
                    {form.formState.errors.origin && (
                      <p className="mt-1 text-xs text-red-600">{form.formState.errors.origin.message}</p>
                    )}
                  </div>
                  <div>
                    <Label htmlFor="dest-add">Destination(s) — up to 6</Label>
                    <div className="flex gap-2">
                      <Input
                        id="dest-add"
                        value={newDest}
                        onChange={(e) => setNewDest(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addDestination())}
                        placeholder="e.g. Goa, Jaipur, Kyoto"
                      />
                      <Button variant="teal" onClick={addDestination}>
                        <Plus className="h-4 w-4" /> Add
                      </Button>
                    </div>
                    <div className="mt-3">
                      <p className="mb-1.5 text-[11px] font-medium text-muted">Popular quick picks:</p>
                      <div className="flex flex-wrap gap-1.5">
                        {POPULAR_DESTINATIONS.map((city) => {
                          const picked = vals.destinations.includes(city);
                          return (
                            <button
                              key={city}
                              type="button"
                              onClick={() => addDestinationValue(city)}
                              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                                picked
                                  ? "border-terracotta bg-terracotta/10 text-terracotta"
                                  : "border-border bg-canvas text-ink hover:border-terracotta/50"
                              }`}
                            >
                              {picked ? "✓ " : "+ "}
                              {city}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                    {vals.destinations.length > 0 && (
                      <div className="mt-3 flex flex-wrap gap-2">
                        {vals.destinations.map((d) => (
                          <Badge key={d} tone="navy" className="gap-1.5 py-1 pl-3 pr-2 text-xs">
                            {d}
                            <button
                              type="button"
                              aria-label={`Remove ${d}`}
                              onClick={() => form.setValue("destinations", vals.destinations.filter((x) => x !== d))}
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <Label htmlFor="tripType">Trip type</Label>
                      <Select id="tripType" {...form.register("tripType")}>
                        <option value="round-trip">Round trip</option>
                        <option value="one-way">One way</option>
                      </Select>
                    </div>
                    <label className="flex items-center gap-2.5 self-end pb-2.5 text-sm text-ink">
                      <input type="checkbox" {...form.register("flexibleDestination")} className="h-4 w-4 accent-terracotta" />
                      Suggest nearby alternatives too
                    </label>
                  </div>
                  <div className="flex items-start gap-2 rounded-xl bg-sand/60 px-3.5 py-2.5 text-xs text-muted">
                    <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-terracotta" />
                    <span>In Step 7 you can pick the exact beaches, forts, markets, or landmarks you want to visit — we&apos;ll order each day geographically on the map so you never backtrack.</span>
                  </div>
                </>
              )}

              {step === 1 && (
                <div className="space-y-4">
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <Label htmlFor="departureDate">Departure date</Label>
                      <Input id="departureDate" type="date" {...form.register("departureDate")} />
                    </div>
                    {vals.tripType === "round-trip" && (
                      <div>
                        <Label htmlFor="returnDate">Return date</Label>
                        <Input id="returnDate" type="date" {...form.register("returnDate")} />
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-canvas p-4">
                    <label className="flex items-center gap-2 text-sm text-ink">
                      <input type="checkbox" {...form.register("flexibleDates")} className="h-4 w-4 accent-terracotta" />
                      My travel dates are flexible (±3 days)
                    </label>
                    <Badge tone="teal">Total: {totalDays} day{totalDays > 1 ? "s" : ""}</Badge>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-5">
                  <div>
                    <Label>Who is traveling?</Label>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                      {COMPANION_TYPES.map((type) => (
                        <button
                          key={type}
                          type="button"
                          onClick={() => form.setValue("companionType", type)}
                          className={`min-h-10 rounded-xl border px-3 text-xs font-medium capitalize transition-colors ${
                            vals.companionType === type
                              ? "border-terracotta bg-terracotta/10 text-terracotta"
                              : "border-border text-ink hover:bg-canvas"
                          }`}
                        >
                          {type}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <Label htmlFor="adults">Adults (12+)</Label>
                      <Input id="adults" type="number" min={1} max={20} {...form.register("adults")} />
                    </div>
                    <div>
                      <Label htmlFor="children">Children (2–11)</Label>
                      <Input id="children" type="number" min={0} max={15} {...form.register("children")} />
                    </div>
                    <div>
                      <Label htmlFor="infants">Infants (0–2)</Label>
                      <Input id="infants" type="number" min={0} max={10} {...form.register("infants")} />
                    </div>
                    <div>
                      <Label htmlFor="rooms">Rooms</Label>
                      <Input id="rooms" type="number" min={1} max={10} {...form.register("rooms")} />
                    </div>
                    <div className="sm:col-span-2">
                      <Label htmlFor="roomSharing">Room-sharing preference</Label>
                      <Select id="roomSharing" {...form.register("roomSharingPreference")}>
                        <option value="private">Private rooms</option>
                        <option value="shared">Shared rooms</option>
                        <option value="family-suite">Family suite</option>
                        <option value="connecting">Connecting rooms</option>
                      </Select>
                    </div>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-4">
                  <div>
                    <Label>Budget tier</Label>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      {BUDGET_TIERS.map((tier) => (
                        <button
                          key={tier}
                          type="button"
                          onClick={() => form.setValue("budgetTier", tier)}
                          className={`min-h-10 rounded-xl border px-3 text-xs font-medium capitalize transition-colors ${
                            vals.budgetTier === tier
                              ? "border-terracotta bg-terracotta/10 text-terracotta"
                              : "border-border text-ink hover:bg-canvas"
                          }`}
                        >
                          {tier.replace("-", " ")}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-3">
                    <div>
                      <Label htmlFor="budgetMode">Calculation mode</Label>
                      <Select id="budgetMode" {...form.register("budgetMode")}>
                        <option value="total">Total budget</option>
                        <option value="per-person">Per person</option>
                        <option value="daily">Daily budget</option>
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor="budgetAmount">Amount</Label>
                      <Input id="budgetAmount" type="number" min={1} {...form.register("budgetAmount")} />
                    </div>
                    <div>
                      <Label htmlFor="currency">Currency</Label>
                      <Select id="currency" {...form.register("currency")}>
                        {["INR", "USD", "EUR", "GBP", "JPY", "AUD", "CAD", "SGD", "AED"].map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </Select>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-4 rounded-xl bg-canvas p-4 text-sm">
                    {(["transportation", "hotels", "food", "activities"] as const).map((k) => (
                      <label key={k} className="flex items-center gap-2 capitalize">
                        <input type="checkbox" {...form.register(`budgetIncludes.${k}`)} className="h-4 w-4 accent-terracotta" />
                        {k}
                      </label>
                    ))}
                  </div>
                </div>
              )}

              {step === 4 && (
                <div className="space-y-5">
                  <div>
                    <Label>Have you already booked your stay?</Label>
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      <button
                        type="button"
                        onClick={() => {
                          form.setValue("hasBookedHotel", false);
                          form.setValue("bookedHotelName", "");
                        }}
                        className={`rounded-xl border px-4 py-3 text-left text-xs transition-colors ${
                          !vals.hasBookedHotel
                            ? "border-terracotta bg-terracotta/10 text-ink"
                            : "border-border bg-surface text-muted hover:bg-canvas"
                        }`}
                      >
                        <p className="font-semibold text-ink">No — suggest &amp; let me book</p>
                        <p className="mt-0.5 text-[11px] text-muted">We&apos;ll find real stays within budget with direct links.</p>
                      </button>
                      <button
                        type="button"
                        onClick={() => form.setValue("hasBookedHotel", true)}
                        className={`rounded-xl border px-4 py-3 text-left text-xs transition-colors ${
                          vals.hasBookedHotel
                            ? "border-sage bg-sage-soft text-ink"
                            : "border-border bg-surface text-muted hover:bg-canvas"
                        }`}
                      >
                        <p className="font-semibold text-ink">Yes — I already booked it</p>
                        <p className="mt-0.5 text-[11px] text-muted">We&apos;ll plan routes &amp; restaurants right around your hotel.</p>
                      </button>
                    </div>
                  </div>

                  {vals.hasBookedHotel ? (
                    <div className="space-y-4 rounded-xl border border-sage/30 bg-sage-soft/45 p-4">
                      <div>
                        <Label htmlFor="bookedHotelName">Booked hotel / villa / stay name</Label>
                        <Input
                          id="bookedHotelName"
                          {...form.register("bookedHotelName")}
                          placeholder="e.g. Radisson Blu Resort Goa, Taj Fort Aguada"
                        />
                      </div>
                      <div>
                        <Label htmlFor="preferredArea">Hotel neighborhood / area</Label>
                        <Input
                          id="preferredArea"
                          {...form.register("preferredArea")}
                          placeholder="e.g. Candolim / Baga, North Goa"
                        />
                      </div>
                      <p className="text-xs text-sage">
                        Room cost will be excluded from your remaining budget estimate so you only see travel, dining &amp; activity spend.
                      </p>
                    </div>
                  ) : (
                    <>
                      <div>
                        <Label>Accommodation type</Label>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                          {ACCOMMODATION_TYPES.map((type) => (
                            <button
                              key={type}
                              type="button"
                              onClick={() => form.setValue("accommodationType", type)}
                              className={`min-h-10 rounded-xl border px-3 text-xs font-medium capitalize transition-colors ${
                                vals.accommodationType === type
                                  ? "border-terracotta bg-terracotta/10 text-terracotta"
                                  : "border-border text-ink hover:bg-canvas"
                              }`}
                            >
                              {type}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div>
                        <Label htmlFor="preferredArea">Preferred neighborhood or area (optional)</Label>
                    <Input
                      id="preferredArea"
                      {...form.register("preferredArea")}
                      placeholder="e.g. North Goa / Calangute, Old Manali, near beach or city center"
                    />
                  </div>
                  <div>
                    <Label>Must-have amenities</Label>
                    <div className="flex flex-wrap gap-2">
                      {STAY_AMENITIES.map((amenity) => {
                        const active = (vals.stayAmenities ?? []).includes(amenity);
                        return (
                          <button
                            key={amenity}
                            type="button"
                            onClick={() => toggleAmenity(amenity)}
                            className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                              active
                                ? "border-terracotta bg-terracotta/10 text-terracotta"
                                : "border-border bg-surface text-ink hover:bg-canvas"
                            }`}
                          >
                            {active ? "✓ " : ""}
                            {amenity}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <Label htmlFor="starRating">Preferred rating ({vals.starRatingPreference}★)</Label>
                    <input
                      id="starRating"
                      type="range"
                      min={2}
                      max={7}
                      value={vals.starRatingPreference}
                      onChange={(e) => form.setValue("starRatingPreference", Number(e.target.value))}
                      className="w-full accent-terracotta"
                    />
                    <div className="mt-1 flex justify-between text-xs text-muted">
                      {[2, 3, 4, 5, 6, 7].map((s) => <span key={s}>{s}★</span>)}
                    </div>
                  </div>
                  <div className="flex items-start gap-2.5 rounded-xl border border-brass/35 bg-brass-soft/60 p-3.5 text-xs text-[#6f5018]">
                    <Info className="mt-0.5 h-4 w-4 shrink-0" />
                    <p>
                      Official hotel star systems vary by country and provider. Selections of <strong>6–7 stars</strong> are treated as luxury/ultra-luxury preferences unless explicitly verified by a trustworthy provider.
                    </p>
                  </div>
                  </>
                  )}
                </div>
              )}

              {step === 5 && (
                <div className="space-y-5">
                  <div>
                    <Label>Preferred transportation (select one or more)</Label>
                    <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                      {TRANSPORT_MODES.map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() => toggleTransport(m)}
                          className={`min-h-11 rounded-xl border px-3 text-sm font-medium capitalize transition-colors ${
                            vals.transportPreferences.includes(m)
                              ? "border-terracotta bg-terracotta/10 text-terracotta"
                              : "border-border text-ink hover:bg-canvas"
                          }`}
                        >
                          {m.replace("-", " ")}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <Label htmlFor="travelClass">Cabin or seat class</Label>
                      <Select id="travelClass" {...form.register("travelClass")}>
                        {TRAVEL_CLASSES.map((c) => (
                          <option key={c} value={c}>{CLASS_LABELS[c]}</option>
                        ))}
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor="departureTimePreference">Preferred departure window</Label>
                      <Select id="departureTimePreference" {...form.register("departureTimePreference")}>
                        {DEPARTURE_TIMES.map((t) => (
                          <option key={t} value={t} className="capitalize">{t.charAt(0).toUpperCase() + t.slice(1)}</option>
                        ))}
                      </Select>
                    </div>
                  </div>
                  <label className="flex items-center gap-2.5 rounded-xl bg-canvas p-3.5 text-sm text-ink">
                    <input type="checkbox" {...form.register("preferNonStop")} className="h-4 w-4 accent-terracotta" />
                    Prefer non-stop flights / direct routes whenever possible
                  </label>
                </div>
              )}

              {step === 6 && (
                <div className="space-y-5">
                  <div className="space-y-3 rounded-xl border border-terracotta/25 bg-sand/45 p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <Label className="mb-0 text-ink">Specific places to visit in {vals.destinations.join(", ") || "your destination"}</Label>
                        <p className="mt-0.5 text-xs text-muted">
                          Tell us the exact beaches, forts, cafés, or landmarks you want — we&apos;ll organize your days by map proximity so nothing is rushed or scattered.
                        </p>
                      </div>
                      <Button variant="outline" size="sm" onClick={fetchPlaceSuggestions} disabled={loadingSuggestions}>
                        <Sparkles className="h-3.5 w-3.5 text-terracotta" /> {loadingSuggestions ? "Finding places…" : "Suggest places"}
                      </Button>
                    </div>
                    <div className="flex gap-2">
                      <Input
                        value={newPlace}
                        onChange={(e) => setNewPlace(e.target.value)}
                        onKeyDown={(e) => e.key === "Enter" && (e.preventDefault(), addCustomPlace())}
                        placeholder="e.g. Baga Beach, Fort Aguada, Old Goa"
                      />
                      <Button variant="teal" size="sm" onClick={addCustomPlace}>
                        <Plus className="h-3.5 w-3.5" /> Add
                      </Button>
                    </div>
                    {suggestedPlaces.length > 0 && (
                      <div className="grid gap-2 sm:grid-cols-2">
                        {suggestedPlaces.map((p) => {
                          const selected = (vals.mustVisitPlaces ?? []).includes(p.name);
                          return (
                            <button
                              key={`${p.city}-${p.name}`}
                              type="button"
                              onClick={() => togglePlace(p.name)}
                              className={`rounded-xl border p-2.5 text-left text-xs transition-colors ${
                                selected ? "border-terracotta bg-terracotta/10 text-ink" : "border-border bg-surface hover:border-obsidian/30"
                              }`}
                            >
                              <p className="font-semibold text-ink">{selected ? "✓ " : ""}{p.name}</p>
                              <p className="mt-0.5 text-[11px] text-muted">{p.whyVisit || p.category}</p>
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {(vals.mustVisitPlaces ?? []).length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {(vals.mustVisitPlaces ?? []).map((p) => (
                          <Badge key={p} tone="teal" className="gap-1.5 py-1 pl-2.5 pr-2">
                            {p}
                            <button type="button" aria-label={`Remove ${p}`} onClick={() => togglePlace(p)}>
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </Badge>
                        ))}
                      </div>
                    )}
                  </div>

                  <div>
                    <Label>Sightseeing & travel interests</Label>
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                      {INTEREST_OPTIONS.map((opt) => (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => toggleInterest(opt)}
                          className={`min-h-10 rounded-xl border px-3 text-xs font-medium capitalize transition-colors ${
                            vals.interests.includes(opt)
                              ? "border-terracotta bg-terracotta/10 text-terracotta"
                              : "border-border text-ink hover:bg-canvas"
                          }`}
                        >
                          {opt}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <Label htmlFor="travelStyle">Daily pace</Label>
                      <Select id="travelStyle" {...form.register("travelStyle")}>
                        <option value="relaxed">Relaxed (2–3 stops/day)</option>
                        <option value="balanced">Balanced (3–4 stops/day)</option>
                        <option value="fast-paced">Fast-paced (packed schedule)</option>
                      </Select>
                    </div>
                    <div>
                      <Label htmlFor="foodPrefs">Food preferences</Label>
                      <Input id="foodPrefs" {...form.register("foodPreferences")} placeholder="e.g. Pure Veg, local seafood, cafés" />
                    </div>
                  </div>

                  <div>
                    <p className="mb-1.5 text-[11px] font-medium text-muted">Quick dietary & meal tags:</p>
                    <div className="flex flex-wrap gap-1.5">
                      {MEAL_TAGS.map((tag) => {
                        const active = foodTagsActive.has(tag.toLowerCase());
                        return (
                          <button
                            key={tag}
                            type="button"
                            onClick={() => toggleMealTag(tag)}
                            className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                              active
                                ? "border-sage bg-sage-soft text-sage"
                                : "border-border bg-surface text-ink hover:bg-canvas"
                            }`}
                          >
                            {active ? "✓ " : ""}
                            {tag}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div>
                    <Label htmlFor="specialReq">Special requirements</Label>
                    <Textarea id="specialReq" rows={3} {...form.register("specialRequirements")} placeholder="Accessibility needs, kid-friendly pacing, anniversary dinner, scooter rental…" />
                  </div>
                </div>
              )}

              {step === 7 && (
                <div className="space-y-4">
                  <h2 className="font-serif text-2xl text-ink">Review your travel brief</h2>
                  <div className="divide-y divide-border rounded-xl border border-border">
                    {[
                      { label: "Route", value: `${vals.origin} → ${vals.destinations.join(", ")} (${vals.tripType})`, editStep: 0 },
                      { label: "Dates", value: `${vals.departureDate}${vals.returnDate ? ` to ${vals.returnDate}` : ""} · ${totalDays} day(s)${vals.flexibleDates ? " · flexible" : ""}`, editStep: 1 },
                      {
                        label: "Travelers",
                        value: `${vals.companionType} · ${vals.adults} adult(s), ${vals.children} child(ren), ${vals.infants} infant(s) · ${vals.rooms} room(s) (${vals.roomSharingPreference})`,
                        editStep: 2,
                      },
                      { label: "Budget", value: `${vals.budgetTier} · ${vals.currency} ${vals.budgetAmount ?? "flexible"} (${vals.budgetMode})`, editStep: 3 },
                      {
                        label: "Stay",
                        value: vals.hasBookedHotel
                          ? `Already booked: ${vals.bookedHotelName || "Your stay"}${vals.preferredArea ? ` (${vals.preferredArea})` : ""}`
                          : `${vals.accommodationType} · ${vals.starRatingPreference}★${vals.preferredArea ? ` · ${vals.preferredArea}` : ""}${(vals.stayAmenities ?? []).length ? ` · ${(vals.stayAmenities ?? []).join(", ")}` : ""}`,
                        editStep: 4,
                      },
                      {
                        label: "Transport",
                        value: `${vals.transportPreferences.join(", ")} · ${CLASS_LABELS[vals.travelClass]} · ${vals.departureTimePreference} departure${vals.preferNonStop ? " · non-stop preferred" : ""}`,
                        editStep: 5,
                      },
                      { label: "Interests & Pace", value: `${vals.interests.join(", ")} · ${vals.travelStyle}`, editStep: 6 },
                      ...((vals.mustVisitPlaces ?? []).length > 0
                        ? [{ label: "Must-visit places", value: (vals.mustVisitPlaces ?? []).join(", "), editStep: 6 }]
                        : []),
                      ...(vals.foodPreferences?.trim()
                        ? [{ label: "Food preferences", value: vals.foodPreferences.trim(), editStep: 6 }]
                        : []),
                      ...(vals.specialRequirements?.trim()
                        ? [{ label: "Special notes", value: vals.specialRequirements.trim(), editStep: 6 }]
                        : []),
                    ].map((row) => (
                      <div key={row.label} className="flex items-center justify-between gap-4 p-3.5 text-sm">
                        <div className="min-w-0">
                          <p className="font-mono text-[10px] font-medium uppercase tracking-[0.08em] text-muted">{row.label}</p>
                          <p className="mt-0.5 text-ink capitalize">{row.value}</p>
                        </div>
                        <Button variant="ghost" size="sm" onClick={() => setStep(row.editStep)}>Edit</Button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>

          <div className="mt-8 flex items-center justify-between border-t border-border pt-5">
            <Button variant="outline" onClick={() => setStep((s) => Math.max(0, s - 1))} disabled={step === 0}>
              <ArrowLeft className="h-4 w-4" /> Back
            </Button>
            {step < STEPS.length - 1 ? (
              <Button variant="teal" onClick={nextStep}>
                Next <ArrowRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button type="submit" variant="primary" size="lg" disabled={submitting}>
                <Sparkles className="h-4 w-4 text-brass" /> {submitting ? "Building Your Plan…" : "Create My Travel Plan"}
              </Button>
            )}
          </div>
        </Card>
      </form>
    </div>
  );
}
