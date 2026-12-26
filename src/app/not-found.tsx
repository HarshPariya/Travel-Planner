import Link from "next/link";
import { Compass } from "lucide-react";
import { Button } from "@/components/ui/primitives";

export default function NotFound() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center px-6 text-center">
      <Compass className="mb-4 h-10 w-10 text-teal" />
      <h1 className="text-3xl font-semibold text-navy">Destination not found</h1>
      <p className="mt-2 max-w-md text-sm text-muted">
        The route you requested does not exist or you do not have access to it.
      </p>
      <Link href="/" className="mt-6">
        <Button variant="primary">Return home</Button>
      </Link>
    </div>
  );
}
