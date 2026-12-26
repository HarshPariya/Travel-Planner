import { Skeleton } from "@/components/ui/primitives";

export default function TripPlanLoading() {
  return (
    <div className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 lg:px-8">
      <div className="flex items-center justify-between border-b border-border pb-4">
        <Skeleton className="h-8 w-32" />
        <Skeleton className="h-8 w-44" />
      </div>
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-10 w-80" />
          <Skeleton className="h-4 w-64" />
        </div>
        <Skeleton className="h-14 w-36" />
      </div>
      <Skeleton className="h-11 w-full" />
      <div className="grid gap-5 lg:grid-cols-3">
        <Skeleton className="h-72 lg:col-span-2" />
        <Skeleton className="h-72" />
      </div>
    </div>
  );
}
