import { Skeleton } from "@/components/ui/primitives";

export default function RootLoading() {
  return (
    <div className="min-h-screen bg-canvas">
      <div className="h-16 border-b border-border bg-canvas" />
      <div className="mx-auto max-w-7xl space-y-6 px-4 py-12 sm:px-6 lg:px-10">
        <Skeleton className="h-6 w-52 rounded-full" />
        <Skeleton className="h-16 w-full max-w-xl" />
        <Skeleton className="h-5 w-full max-w-md" />
      </div>
    </div>
  );
}
