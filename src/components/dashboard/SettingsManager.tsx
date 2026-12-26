"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { Download, Trash2 } from "lucide-react";
import { Button, Card, Input, Label, Select } from "@/components/ui/primitives";

export function SettingsManager({
  initial,
}: {
  initial: { name: string; homeCity: string; preferredCurrency: string; preferredTravelStyle: string; dietaryNotes: string };
}) {
  const router = useRouter();
  const [form, setForm] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/user/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      if (!res.ok) throw new Error();
      toast.success("Profile updated.");
      router.refresh();
    } catch {
      toast.error("Could not update profile.");
    } finally {
      setSaving(false);
    }
  }

  async function deleteAccount() {
    setDeleting(true);
    try {
      const res = await fetch("/api/user/delete", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ confirm: confirmText }),
      });
      if (!res.ok) throw new Error();
      toast.success("Account deleted.");
      router.replace("/");
      router.refresh();
    } catch {
      toast.error('Type "DELETE" exactly to confirm account removal.');
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      <Card className="p-6">
        <h2 className="text-lg font-semibold text-navy">Profile Preferences</h2>
        <form onSubmit={saveProfile} className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="set-name">Display name</Label>
            <Input id="set-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="set-city">Home city</Label>
            <Input id="set-city" value={form.homeCity} onChange={(e) => setForm({ ...form, homeCity: e.target.value })} />
          </div>
          <div>
            <Label htmlFor="set-curr">Default currency</Label>
            <Select id="set-curr" value={form.preferredCurrency} onChange={(e) => setForm({ ...form, preferredCurrency: e.target.value })}>
              {["USD", "EUR", "GBP", "INR", "JPY", "AUD", "CAD", "SGD", "AED"].map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="set-style">Travel pace</Label>
            <Select id="set-style" value={form.preferredTravelStyle} onChange={(e) => setForm({ ...form, preferredTravelStyle: e.target.value })}>
              <option value="relaxed">Relaxed</option>
              <option value="balanced">Balanced</option>
              <option value="fast-paced">Fast-paced</option>
            </Select>
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="set-diet">Dietary notes</Label>
            <Input id="set-diet" value={form.dietaryNotes} onChange={(e) => setForm({ ...form, dietaryNotes: e.target.value })} />
          </div>
          <div className="sm:col-span-2">
            <Button type="submit" variant="teal" disabled={saving}>{saving ? "Saving…" : "Save changes"}</Button>
          </div>
        </form>
      </Card>

      <Card className="p-6">
        <h2 className="text-lg font-semibold text-navy">Data Export</h2>
        <p className="mt-1 text-sm text-muted">Download a personal copy of your profile, trips, itineraries, saved places, and messages.</p>
        <a href="/api/user/export" className="mt-4 inline-block">
          <Button variant="outline"><Download className="h-4 w-4" /> Download my data</Button>
        </a>
      </Card>

      <Card className="border-red-200 p-6">
        <h2 className="text-lg font-semibold text-red-700">Delete Account</h2>
        <p className="mt-1 text-sm text-muted">
          Permanently removes your user record, sessions, trips, itineraries, saved places, and agent events.
        </p>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <Input
            placeholder='Type "DELETE" to confirm'
            value={confirmText}
            onChange={(e) => setConfirmText(e.target.value)}
            className="sm:max-w-xs"
          />
          <Button variant="danger" onClick={deleteAccount} disabled={deleting || confirmText !== "DELETE"}>
            <Trash2 className="h-4 w-4" /> {deleting ? "Deleting…" : "Delete account"}
          </Button>
        </div>
      </Card>
    </div>
  );
}
