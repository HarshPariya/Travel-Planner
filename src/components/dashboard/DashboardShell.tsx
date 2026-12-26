"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  Bookmark,
  LayoutDashboard,
  LogOut,
  Menu,
  PlusCircle,
  Settings,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils/cn";
import { Button } from "@/components/ui/primitives";
import { BrandLogo } from "@/components/ui/BrandLogo";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Overview", icon: LayoutDashboard },
  { href: "/dashboard/trips/new", label: "New Trip", icon: PlusCircle },
  { href: "/dashboard/saved", label: "Saved", icon: Bookmark },
  { href: "/dashboard/notifications", label: "Notifications", icon: Bell },
  { href: "/dashboard/settings", label: "Settings", icon: Settings },
];

export function DashboardShell({
  user,
  signOutAction,
  unreadNotifications = 0,
  children,
}: {
  user: { name?: string | null; email?: string | null; image?: string | null };
  signOutAction: () => Promise<void>;
  unreadNotifications?: number;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navContent = (
    <div className="flex h-full flex-col">
      <div className="px-5 py-6">
        <BrandLogo tone="dark" href="/dashboard" onClick={() => setMobileOpen(false)} />
      </div>
      <nav aria-label="Dashboard navigation" className="flex-1 space-y-1 px-3 py-2">
        {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || (href !== "/dashboard" && pathname.startsWith(href));
          return (
            <Link
              key={href}
              href={href}
              prefetch={true}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex min-h-10 items-center gap-3 rounded-xl px-3.5 text-sm font-medium transition-colors",
                active ? "bg-terracotta text-white" : "text-white/70 hover:bg-white/10 hover:text-white",
              )}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="flex-1">{label}</span>
              {href === "/dashboard/notifications" && unreadNotifications > 0 && (
                <span
                  aria-label={`${unreadNotifications} unread notifications`}
                  className={`inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums ${
                    active ? "bg-white text-terracotta" : "bg-terracotta text-white"
                  }`}
                >
                  {unreadNotifications > 99 ? "99+" : unreadNotifications}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      <div className="border-t border-white/10 p-4">
        <div className="mb-3 truncate text-xs text-slate-300">
          <p className="truncate font-semibold text-white">{user.name || "Traveler"}</p>
          <p className="truncate text-slate-400">{user.email}</p>
        </div>
        <form action={signOutAction}>
          <Button type="submit" variant="outline" size="sm" className="w-full border-white/20 bg-white/5 text-white hover:bg-white/15">
            <LogOut className="h-3.5 w-3.5" /> Sign out
          </Button>
        </form>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-dvh bg-canvas">
      {/* Desktop sticky sidebar */}
      <aside className="hidden w-64 shrink-0 border-r border-white/10 bg-obsidian lg:sticky lg:top-0 lg:block lg:h-dvh">{navContent}</aside>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="fixed inset-0 bg-obsidian/60 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
          <aside className="relative z-10 h-dvh w-64 max-w-[82vw] overflow-y-auto bg-obsidian shadow-xl safe-pt safe-pb">{navContent}</aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-canvas/95 px-4 backdrop-blur-xs lg:hidden safe-pt">
          <button
            type="button"
            aria-label={mobileOpen ? "Close sidebar" : "Open sidebar"}
            onClick={() => setMobileOpen((v) => !v)}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-border text-ink"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
          <BrandLogo tone="light" href="/dashboard" className="scale-90" />
          <Link href="/dashboard/trips/new" className="text-terracotta">
            <PlusCircle className="h-5 w-5" />
          </Link>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 safe-pb">{children}</main>
      </div>
    </div>
  );
}
