"use client";

import Link from "next/link";
import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/primitives";

export default function GlobalError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-6 text-center">
      <div className="mb-4 rounded-full bg-amber-50 p-4 text-amber-700">
        <AlertTriangle className="h-7 w-7" />
      </div>
      <h1 className="text-2xl font-semibold text-navy">Something went wrong</h1>
      <p className="mt-2 max-w-md text-sm text-muted">
        An unexpected error interrupted this page. Your saved trips are completely safe.
      </p>
      <div className="mt-6 flex gap-3">
        <Button onClick={reset} variant="teal">Try again</Button>
        <Link href="/dashboard">
          <Button variant="outline">Back to dashboard</Button>
        </Link>
      </div>
    </div>
  );
}
