"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Compass } from "lucide-react";
import { cn } from "@/lib/utils/cn";

export function BrandLogo({
  tone = "light",
  href = "/",
  className,
  onClick,
}: {
  tone?: "light" | "dark" | "overlay";
  href?: "/" | "/dashboard";
  className?: string;
  onClick?: () => void;
}) {
  const pathname = usePathname();

  return (
    <Link
      href={href}
      aria-label={href === "/dashboard" ? "Meridian — Go to dashboard" : "Meridian — Go to home page"}
      onClick={(e) => {
        onClick?.();
        if (pathname === href) {
          e.preventDefault();
          window.scrollTo({ top: 0, behavior: "smooth" });
        }
      }}
      className={cn(
        "group inline-flex items-center gap-2.5 rounded-full transition-opacity hover:opacity-85 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-terracotta",
        tone === "light" ? "text-ink" : "text-white",
        className,
      )}
    >
      <span
        className={cn(
          "flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition-transform duration-200 group-hover:scale-105",
          tone === "light" && "bg-obsidian text-terracotta",
          tone === "dark" && "bg-terracotta text-white",
          tone === "overlay" && "border border-white/25 bg-obsidian/55 text-terracotta backdrop-blur-xs",
        )}
      >
        <Compass className="h-4 w-4" />
      </span>
      <span className="font-serif text-[22px] tracking-tight">Meridian</span>
    </Link>
  );
}
