"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Button, Card, Input, Label, Select } from "@/components/ui/primitives";

export function OnboardingForm({ initialName }: { initialName: string }) {
  const router = useRouter();
  const [name, setName] = useState(initialName);
  const [homeCity, setHomeCity] = useState("");
  const [preferredCurrency, setPreferredCurrency] = useState("USD");
  const [preferredTravelStyle, setPreferredTravelStyle] = useState("balanced");
  const [dietaryNotes, setDietaryNotes] = useState("");
  const [saving, setSaving] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/user/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, homeCity, preferredCurrency, preferredTravelStyle, dietaryNotes, onboarded: true }),
      });
      if (!res.ok) throw new Error("Failed to save profile");
      toast.success("Preferences saved.");
      router.push("/dashboard");
      router.refresh();
    } catch {
      toast.error("Could not save onboarding preferences.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <Card className="w-full max-w-lg p-6 sm:p-8">
      <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-terracotta">First step</p>
      <h1 className="mt-1 font-serif text-3xl text-ink">Welcome to Meridian</h1>
      <p className="mt-1.5 text-sm text-muted">Set your default travel profile so our agents personalize every trip.</p>
      <form onSubmit={onSubmit} className="mt-6 space-y-4">
        <div>
          <Label htmlFor="onb-name">Full name</Label>
          <Input id="onb-name" value={name} onChange={(e) => setName(e.target.value)} required minLength={2} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="onb-city">Home city</Label>
            <Input id="onb-city" value={homeCity} onChange={(e) => setHomeCity(e.target.value)} placeholder="e.g. Mumbai, London" />
          </div>
          <div>
            <Label htmlFor="onb-curr">Preferred currency</Label>
            <Select id="onb-curr" value={preferredCurrency} onChange={(e) => setPreferredCurrency(e.target.value)}>
              {["USD", "EUR", "GBP", "INR", "JPY", "AUD", "CAD", "SGD", "AED"].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </Select>
          </div>
        </div>
        <div>
          <Label htmlFor="onb-style">Default travel pace</Label>
          <Select id="onb-style" value={preferredTravelStyle} onChange={(e) => setPreferredTravelStyle(e.target.value)}>
            <option value="relaxed">Relaxed</option>
            <option value="balanced">Balanced</option>
            <option value="fast-paced">Fast-paced</option>
          </Select>
        </div>
        <div>
          <Label htmlFor="onb-diet">Food / dietary preferences</Label>
          <Input id="onb-diet" value={dietaryNotes} onChange={(e) => setDietaryNotes(e.target.value)} placeholder="Vegetarian, halal, gluten-free, etc." />
        </div>
        <Button type="submit" variant="teal" size="lg" className="w-full" disabled={saving}>
          {saving ? "Saving…" : "Continue to Dashboard"}
        </Button>
      </form>
    </Card>
  );
}
