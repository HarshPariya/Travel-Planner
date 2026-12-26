import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils/cn";
import type { VerificationStatus } from "@/ai/schemas/plan";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium tracking-[-0.01em] transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta disabled:pointer-events-none disabled:opacity-50 min-h-10 cursor-pointer",
  {
    variants: {
      variant: {
        primary: "bg-obsidian text-canvas hover:bg-navy-light active:scale-[0.99]",
        teal: "bg-terracotta text-white hover:bg-terracotta-dark active:scale-[0.99] shadow-[0_1px_2px_rgba(196,93,58,0.28)]",
        gold: "bg-terracotta text-white hover:bg-terracotta-dark active:scale-[0.99] font-medium shadow-[0_4px_14px_rgba(196,93,58,0.3)]",
        outline: "border border-border bg-surface text-ink hover:border-obsidian/40 hover:bg-sand/50",
        ghost: "text-ink hover:bg-sand/70",
        danger: "bg-[#9e2a2b] text-white hover:bg-[#822021]",
      },
      size: {
        sm: "min-h-8 px-3.5 text-xs",
        md: "px-5 py-2",
        lg: "min-h-12 px-7 text-[15px]",
        icon: "h-10 w-10 p-0",
      },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export function Button({ className, variant, size, type = "button", ...props }: ButtonProps) {
  return <button type={type} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}

export function Card({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-border bg-surface shadow-[0_1px_2px_rgba(23,22,20,0.03)]",
        className,
      )}
      {...props}
    />
  );
}

export function Badge({
  className,
  tone = "neutral",
  ...props
}: React.HTMLAttributes<HTMLSpanElement> & { tone?: "neutral" | "teal" | "gold" | "navy" | "warn" | "danger" }) {
  const tones = {
    neutral: "bg-sand text-muted border-border",
    teal: "bg-sage-soft text-sage border-sage/20",
    gold: "bg-brass-soft text-[#7d581c] border-brass/30",
    navy: "bg-obsidian/[0.06] text-ink border-obsidian/15",
    warn: "bg-[#fdf3e7] text-[#8a4f16] border-[#edd0a8]",
    danger: "bg-[#fceaea] text-[#8c2626] border-[#ecc0c0]",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium tracking-[0.01em]",
        tones[tone],
        className,
      )}
      {...props}
    />
  );
}

const VERIFICATION_META: Record<VerificationStatus, { label: string; tone: "teal" | "navy" | "gold" | "warn" }> = {
  live_verified: { label: "Live verified", tone: "teal" },
  research_result: { label: "Research result", tone: "navy" },
  estimated: { label: "Estimated", tone: "gold" },
  not_verified: { label: "Not verified", tone: "warn" },
};

export function VerificationBadge({ status }: { status: VerificationStatus }) {
  const meta = VERIFICATION_META[status];
  return <Badge tone={meta.tone}>{meta.label}</Badge>;
}

export const Input = React.forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(
  ({ className, ...props }, ref) => (
    <input
      ref={ref}
      className={cn(
        "min-h-11 w-full rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-ink placeholder:text-muted/65 transition-colors focus:border-terracotta focus:outline-none",
        className,
      )}
      {...props}
    />
  ),
);
Input.displayName = "Input";

export const Select = React.forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  ({ className, ...props }, ref) => (
    <select
      ref={ref}
      className={cn(
        "min-h-11 w-full rounded-xl border border-border bg-surface px-3.5 py-2 text-sm text-ink transition-colors focus:border-terracotta focus:outline-none",
        className,
      )}
      {...props}
    />
  ),
);
Select.displayName = "Select";

export const Textarea = React.forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(
  ({ className, ...props }, ref) => (
    <textarea
      ref={ref}
      className={cn(
        "w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-sm text-ink placeholder:text-muted/65 transition-colors focus:border-terracotta focus:outline-none",
        className,
      )}
      {...props}
    />
  ),
);
Textarea.displayName = "Textarea";

export function Label({ className, ...props }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn("mb-1.5 block font-mono text-[11px] font-medium uppercase tracking-[0.08em] text-muted", className)} {...props} />;
}

export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-xl bg-sand", className)} />;
}
