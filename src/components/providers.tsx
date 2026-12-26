"use client";

import { useState, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "sonner";
import { MotionConfig } from "framer-motion";

export function Providers({ children }: { children: ReactNode }) {
  const [queryClient] = useState(
    () =>
      new QueryClient({
        defaultOptions: {
          queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
        },
      }),
  );

  return (
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={queryClient}>
        {children}
        <Toaster
          position="bottom-right"
          duration={3500}
          visibleToasts={2}
          closeButton
          toastOptions={{
            className:
              "!rounded-xl !border !border-border/70 !bg-surface/75 !px-3.5 !py-2.5 !text-xs !font-medium !text-ink !shadow-[0_6px_20px_rgba(23,22,20,0.08)] !backdrop-blur-md !max-w-[290px]",
          }}
        />
      </QueryClientProvider>
    </MotionConfig>
  );
}
