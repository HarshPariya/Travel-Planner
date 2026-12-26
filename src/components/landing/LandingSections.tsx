"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { motion } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Menu,
  ShieldCheck,
  Wallet,
  MapPin,
  Clock,
  ChevronDown,
  X,
  Globe,
  Layers,
} from "lucide-react";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { BrandLogo } from "@/components/ui/BrandLogo";
import { AGENT_TEAM, DEMO_TESTIMONIALS, FAQ_ITEMS, FEATURED_DESTINATIONS } from "./data";

const NAV_LINKS = [
  { label: "Destinations", href: "#destinations" },
  { label: "How It Works", href: "#how-it-works" },
  { label: "Features", href: "#features" },
  { label: "Stories", href: "#about" },
  { label: "FAQ", href: "#faq" },
];

export function LandingNavbar({ isLoggedIn = false }: { isLoggedIn?: boolean }) {
  const [open, setOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<string>("");

  useEffect(() => {
    const ids = NAV_LINKS.map((l) => l.href.replace("#", ""));
    const sections = ids
      .map((id) => document.getElementById(id))
      .filter((el): el is HTMLElement => Boolean(el));
    if (!sections.length || typeof IntersectionObserver === "undefined") return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries
          .filter((e) => e.isIntersecting)
          .sort((a, b) => b.intersectionRatio - a.intersectionRatio)[0];
        if (visible?.target.id) setActiveSection(`#${visible.target.id}`);
      },
      { rootMargin: "-25% 0px -55% 0px", threshold: [0.1, 0.35, 0.6] },
    );

    sections.forEach((sec) => observer.observe(sec));
    const onScrollTop = () => {
      if (window.scrollY < 180) setActiveSection("");
    };
    window.addEventListener("scroll", onScrollTop, { passive: true });
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", onScrollTop);
    };
  }, []);

  return (
    <header className="sticky top-0 z-50 border-b border-border bg-canvas safe-pt">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-10">
        <BrandLogo tone="light" href={isLoggedIn ? "/dashboard" : "/"} />

        <nav aria-label="Primary navigation" className="hidden items-center gap-7 lg:flex">
          {NAV_LINKS.map((l) => {
            const active = activeSection === l.href;
            return (
              <a
                key={l.href}
                href={l.href}
                onClick={() => setActiveSection(l.href)}
                aria-current={active ? "location" : undefined}
                className={`group relative py-1.5 text-[13px] transition-colors ${active ? "font-serif text-[15px] italic text-terracotta" : "font-medium text-muted hover:text-ink"
                  }`}
              >
                {l.label}
                {/* Dual editorial terracotta underline on active/hover section */}
                <span
                  className={`pointer-events-none absolute inset-x-0 -bottom-0.5 flex flex-col gap-[2px] transition-opacity duration-200 ${active ? "opacity-100" : "opacity-0 group-hover:opacity-60"
                    }`}
                >
                  <span className="block h-[1.5px] w-full -skew-x-12 rounded-full bg-terracotta" />
                  <span className="mx-auto block h-[1px] w-4/5 -skew-x-12 rounded-full bg-terracotta/70" />
                </span>
              </a>
            );
          })}
        </nav>

        <div className="hidden items-center gap-2.5 md:flex">
          <Link href={isLoggedIn ? "/dashboard" : "/login"}>
            <Button variant="ghost" size="sm">{isLoggedIn ? "Dashboard" : "Sign in"}</Button>
          </Link>
          <Link href="/dashboard/trips/new">
            <Button variant="teal" size="sm">
              Start Planning <ArrowUpRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        </div>

        <button
          type="button"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-border text-ink lg:hidden"
        >
          {open ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
        </button>
      </div>

      {open && (
        <div className="border-t border-border bg-canvas px-4 pb-6 pt-3 lg:hidden">
          <nav className="flex flex-col gap-1">
            {NAV_LINKS.map((l) => (
              <a
                key={l.href}
                href={l.href}
                onClick={() => setOpen(false)}
                className="rounded-xl px-3 py-2.5 text-sm font-medium text-ink hover:bg-sand"
              >
                {l.label}
              </a>
            ))}
          </nav>
          <div className="mt-4 flex flex-col gap-2">
            <Link href={isLoggedIn ? "/dashboard" : "/login"} onClick={() => setOpen(false)}>
              <Button variant="outline" className="w-full">
                {isLoggedIn ? "Go to Dashboard" : "Login with Google"}
              </Button>
            </Link>
            <Link href="/dashboard/trips/new" onClick={() => setOpen(false)}>
              <Button variant="teal" className="w-full">Start Planning</Button>
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}

export function LandingContent() {
  const [selectedDest, setSelectedDest] = useState(0);
  const [direction, setDirection] = useState(1);
  const [paused, setPaused] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const activeDest = FEATURED_DESTINATIONS[selectedDest]!;
  const total = FEATURED_DESTINATIONS.length;

  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => {
      setDirection(1);
      setSelectedDest((i) => (i + 1) % total);
    }, 2000);
    return () => clearInterval(id);
  }, [paused, total]);

  const stepDest = (delta: number) => {
    setDirection(delta >= 0 ? 1 : -1);
    setSelectedDest((i) => (i + delta + total) % total);
  };

  const selectDest = (idx: number) => {
    setDirection(idx >= selectedDest ? 1 : -1);
    setSelectedDest(idx);
  };

  const fmtIdx = (n: number) => String(n + 1).padStart(2, "0");

  return (
    <main id="home">
      {/* Editorial Split Hero */}
      <section className="relative overflow-hidden border-b border-border bg-canvas editorial-grid">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-14 sm:px-6 md:py-22 lg:grid-cols-12 lg:gap-14 lg:px-10">
          <motion.div
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="lg:col-span-6"
          >
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-border bg-surface px-3.5 py-1.5 font-mono text-[11px] uppercase tracking-[0.1em] text-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-terracotta" />
              Your Personal AI Travel Atelier
            </div>

            <h1 className="font-serif text-[clamp(2.75rem,6vw,4.75rem)] font-normal leading-[1.03] tracking-[-0.03em] text-ink">
              Your Next Journey,{" "}
              <br className="hidden sm:block" />
              Planned by <em className="italic text-terracotta">Intelligence.</em>
            </h1>

            <p className="mt-6 max-w-xl text-base leading-[1.65] text-muted sm:text-[17px]">
              Discover destinations, compare stays, optimize your budget, and create your perfect travel experience with your personal AI travel team — every source cited, every estimate honest.
            </p>

            <div className="mt-9 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link href="/dashboard/trips/new">
                <Button variant="teal" size="lg" className="w-full sm:w-auto">
                  Start Planning <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <a href="#how-it-works">
                <Button variant="outline" size="lg" className="w-full sm:w-auto">
                  Explore the 10 Agents
                </Button>
              </a>
            </div>

            <div className="mt-10 grid grid-cols-3 gap-4 border-t border-border pt-6">
              <div>
                <p className="font-mono text-lg font-semibold text-ink tabular-nums">10</p>
                <p className="text-xs text-muted">Specialist agents</p>
              </div>
              <div>
                <p className="font-mono text-lg font-semibold text-ink tabular-nums">Live</p>
                <p className="text-xs text-muted">Progress updates</p>
              </div>
              <div>
                <p className="font-mono text-lg font-semibold text-sage tabular-nums">0</p>
                <p className="text-xs text-muted">Fabricated prices</p>
              </div>
            </div>
          </motion.div>

          {/* Framed Editorial 10-Destination Cinematic Carousel */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.55, delay: 0.08 }}
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
            onFocus={() => setPaused(true)}
            onBlur={() => setPaused(false)}
            className="lg:col-span-6"
          >
            <div className="rounded-[24px] border border-border bg-surface p-3 shadow-[0_14px_45px_rgba(23,22,20,0.08)] sm:p-4">
              <div className="relative aspect-[4/3] w-full overflow-hidden rounded-[18px] bg-obsidian">
                {FEATURED_DESTINATIONS.map((d, idx) => {
                  const isActive = idx === selectedDest;
                  const slideOffset = isActive ? "translate-x-0 opacity-100 scale-100 z-[1]" : direction >= 0 ? "-translate-x-6 opacity-0 scale-[1.06] z-0" : "translate-x-6 opacity-0 scale-[1.06] z-0";
                  return (
                    <div
                      key={d.name}
                      className={`absolute inset-0 transition-all duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${slideOffset} ${isActive ? "" : "pointer-events-none"
                        }`}
                    >
                      <Image
                        src={d.image}
                        alt={d.name}
                        fill
                        priority={idx < 3}
                        sizes="(max-width: 1024px) 100vw, 48vw"
                        className={`object-cover ${isActive && !paused ? "animate-ken-burns" : ""}`}
                      />
                    </div>
                  );
                })}

                {/* Prev / Next Controls */}
                <div className="absolute right-3 top-3 z-10 flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Previous destination"
                    onClick={() => stepDest(-1)}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-obsidian/55 text-white backdrop-blur-xs transition-all hover:scale-105 hover:bg-obsidian/85"
                  >
                    <ChevronLeft className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    aria-label="Next destination"
                    onClick={() => stepDest(1)}
                    className="flex h-8 w-8 items-center justify-center rounded-full border border-white/25 bg-obsidian/55 text-white backdrop-blur-xs transition-all hover:scale-105 hover:bg-obsidian/85"
                  >
                    <ChevronRight className="h-4 w-4" />
                  </button>
                </div>

                <span className="absolute left-3 top-3 z-10 rounded-full border border-white/20 bg-obsidian/55 px-2.5 py-0.5 font-mono text-[10px] text-white backdrop-blur-xs">
                  {fmtIdx(selectedDest)} / {total}
                </span>

                <div className="absolute inset-x-0 bottom-0 z-10 bg-gradient-to-t from-obsidian/92 via-obsidian/45 to-transparent p-5 sm:p-6">
                  <div key={activeDest.name} className="animate-caption-rise flex items-end justify-between gap-4">
                    <div>
                      <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#f0c79e]">{activeDest.region}</p>
                      <p className="mt-1 font-serif text-2xl text-white sm:text-3xl">{activeDest.name}</p>
                    </div>
                    <Link
                      href={`/dashboard/trips/new?dest=${encodeURIComponent(activeDest.city)}`}
                      className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/25 bg-white/15 px-3.5 py-1.5 font-mono text-[11px] text-white backdrop-blur-xs transition-all hover:scale-105 hover:border-terracotta hover:bg-terracotta"
                    >
                      Plan {activeDest.days} <ArrowUpRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>

                {/* Live 2-second animated countdown progress bar */}
                <div className="absolute inset-x-0 bottom-0 z-20 h-[3px] bg-white/20">
                  <div
                    key={`${selectedDest}-${paused}`}
                    className={`h-full w-full bg-terracotta ${paused ? "scale-x-0" : "animate-slide-progress"}`}
                  />
                </div>
              </div>

              {/* Balanced wrapped 10-destination selector strip (zero clipping!) */}
              <div role="tablist" aria-label="Choose featured destination" className="mt-3 grid grid-cols-5 gap-1.5 px-0.5">
                {FEATURED_DESTINATIONS.map((d, idx) => (
                  <button
                    key={d.name}
                    role="tab"
                    type="button"
                    aria-selected={idx === selectedDest}
                    onClick={() => selectDest(idx)}
                    className={`truncate rounded-full px-2 py-1.5 text-center text-[11px] font-medium transition-all ${idx === selectedDest
                        ? "bg-obsidian text-canvas shadow-xs"
                        : "bg-sand/75 text-muted hover:bg-sand hover:text-ink"
                      }`}
                  >
                    {d.city}
                  </button>
                ))}
              </div>

              <div className="mt-3 flex flex-col justify-between gap-3 rounded-[14px] bg-sand/70 p-4 sm:flex-row sm:items-center">
                <div className="space-y-1 text-xs text-ink">
                  <p className="flex items-center gap-2 font-medium">
                    <CheckCircle2 className="h-3.5 w-3.5 text-sage" /> Requirements & seasonal window analyzed
                  </p>
                  <p className="flex items-center gap-2 text-muted">
                    <Clock className="h-3.5 w-3.5 text-terracotta" /> Sources cited · live prices verified before booking
                  </p>
                </div>
                <Badge tone="teal">Verified pipeline</Badge>
              </div>
            </div>
          </motion.div>
        </div>
      </section>

      {/* Proof / Verification Strip */}
      <section className="border-b border-border bg-sand/55 py-5">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-6 gap-y-2.5 px-4 text-xs sm:justify-between sm:px-6 lg:px-10">
          <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-muted">Radical transparency labels</span>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Badge tone="teal">Live verified</Badge>
            <Badge tone="navy">Research result</Badge>
            <Badge tone="gold">Estimated</Badge>
            <Badge tone="warn">Not verified</Badge>
          </div>
        </div>
      </section>

      {/* Curated Destination Previews */}
      <section id="destinations" className="scroll-mt-20 mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-10 lg:py-28">
        <div className="flex flex-col justify-between gap-4 border-b border-border pb-8 sm:flex-row sm:items-end">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-terracotta">Curated Dispatch</p>
            <h2 className="mt-2 font-serif text-4xl tracking-tight text-ink sm:text-[44px]">
              Interactive destination previews
            </h2>
          </div>
          <Link href="/dashboard/trips/new" className="inline-flex items-center gap-1 text-sm font-medium text-ink transition-colors hover:text-terracotta">
            Plan any destination <ArrowUpRight className="h-4 w-4" />
          </Link>
        </div>

        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
          {FEATURED_DESTINATIONS.map((dest, idx) => {
            const active = selectedDest === idx;
            return (
              <button
                key={dest.name}
                type="button"
                onClick={() => {
                  selectDest(idx);
                  window.scrollTo({ top: 0, behavior: "smooth" });
                }}
                className={`group overflow-hidden rounded-2xl border bg-surface text-left transition-all hover:-translate-y-1 ${active ? "border-terracotta ring-1 ring-terracotta/30" : "border-border hover:border-obsidian/30"
                  }`}
              >
                <div className="relative aspect-[4/3] w-full overflow-hidden">
                  <Image
                    src={dest.image}
                    alt={dest.name}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 20vw"
                    className="object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <span className="absolute left-2.5 top-2.5 rounded-full bg-obsidian/70 px-2 py-0.5 font-mono text-[10px] text-canvas backdrop-blur-xs">
                    {fmtIdx(idx)}
                  </span>
                </div>
                <div className="p-4">
                  <div className="flex items-center justify-between text-[10px]">
                    <span className="truncate font-mono uppercase tracking-[0.05em] text-terracotta">{dest.region}</span>
                    <span className="shrink-0 font-mono text-muted">{dest.days}</span>
                  </div>
                  <h3 className="mt-1.5 font-serif text-lg leading-snug text-ink">{dest.name}</h3>
                  <ul className="mt-2.5 space-y-1 border-t border-border/80 pt-2.5 text-[11px] text-muted">
                    {dest.highlights.map((h) => (
                      <li key={h} className="flex items-center gap-1.5">
                        <MapPin className="h-3 w-3 shrink-0 text-terracotta" /> <span className="truncate">{h}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Multi-Agent Orchestra */}
      <section id="how-it-works" className="scroll-mt-20 border-y border-border bg-obsidian py-20 text-canvas lg:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
          <div className="max-w-2xl">
            <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#e8a384]">Supervisor Architecture</p>
            <h2 className="mt-3 font-serif text-4xl leading-tight text-white sm:text-[48px]">
              How our <em className="italic text-[#f0c79e]">ten AI agents</em> coordinate your trip
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-white/70 sm:text-base">
              A coordinated team of ten travel specialists works behind the scenes — researching real places, comparing routes and stays, and updating you live as your itinerary takes shape.
            </p>
          </div>

          <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-white/12 bg-white/12 sm:grid-cols-2 lg:grid-cols-4">
            {AGENT_TEAM.map((item) => (
              <div key={item.step} className="flex flex-col justify-between bg-obsidian p-6 transition-colors hover:bg-[#1f1d1a]">
                <div>
                  <span className="font-mono text-xs text-[#e8a384]">{item.step}</span>
                  <h3 className="mt-3 font-serif text-2xl text-white">{item.name}</h3>
                </div>
                <p className="mt-3 text-sm leading-relaxed text-white/65">{item.desc}</p>
              </div>
            ))}
            <div className="flex flex-col justify-between bg-terracotta p-6 text-white">
              <span className="font-mono text-xs text-white/80">Ready</span>
              <div>
                <h3 className="font-serif text-2xl">Watch them work live</h3>
                <Link href="/dashboard/trips/new" className="mt-3 inline-flex items-center gap-1.5 text-sm font-medium underline underline-offset-4">
                  Launch a trip <ArrowRight className="h-4 w-4" />
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities */}
      <section id="features" className="scroll-mt-20 mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-10 lg:py-28">
        <div className="max-w-2xl">
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-terracotta">Craft & Safety</p>
          <h2 className="mt-2 font-serif text-4xl tracking-tight text-ink sm:text-[44px]">
            Built for accuracy, calm control, and trust
          </h2>
        </div>
        <div className="mt-12 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          {[
            { icon: Globe, title: "Source Transparency", text: "Every hotel, destination fact, and quote carries a provider name, direct URL, retrieval timestamp, and verification badge." },
            { icon: Wallet, title: "3-Tier Budget Comparison", text: "Compare Economical, Balanced, and Premium options side by side. Change your budget anytime without starting over." },
            { icon: Layers, title: "Versioned Scoped Edits", text: "Ask the assistant to adjust your budget, add a city, or trim an activity. Previous itinerary versions stay one click away." },
            { icon: ShieldCheck, title: "Built for Privacy & Safety", text: "Your trips stay strictly private to your account, with careful checks on every external link and recommendation." },
            { icon: Compass, title: "Interactive Maps & Routes", text: "Visualize stays, attractions, dining, real road distances, and travel times so every day flows smoothly." },
            { icon: CheckCircle2, title: "Secure Booking Links", text: "Confirm before heading to official provider pages — no card details stored and no surprise reservations." },
          ].map(({ icon: Icon, title, text }) => (
            <Card key={title} className="p-6 transition-colors hover:border-obsidian/25">
              <div className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-sand text-terracotta">
                <Icon className="h-4.5 w-4.5" />
              </div>
              <h3 className="mt-5 font-serif text-2xl text-ink">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted">{text}</p>
            </Card>
          ))}
        </div>
      </section>

      {/* Editorial Pull-Quote Testimonials */}
      <section id="about" className="scroll-mt-20 border-y border-border bg-sand/55 py-20 lg:py-28">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-terracotta">Traveler Notes</p>
              <h2 className="mt-2 font-serif text-4xl tracking-tight text-ink sm:text-[44px]">Why travelers choose Meridian</h2>
            </div>
            <Badge tone="gold">Sample traveler stories</Badge>
          </div>
          <div className="mt-10 grid gap-6 md:grid-cols-3">
            {DEMO_TESTIMONIALS.map((t) => (
              <Card key={t.trip} className="flex flex-col justify-between p-7">
                <p className="font-serif text-[21px] leading-[1.4] text-ink">“{t.quote}”</p>
                <div className="mt-6 border-t border-border pt-4">
                  <p className="text-sm font-semibold text-ink">{t.author}</p>
                  <p className="mt-0.5 font-mono text-[11px] uppercase tracking-[0.06em] text-muted">{t.trip}</p>
                </div>
              </Card>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="scroll-mt-20 mx-auto max-w-3xl px-4 py-20 sm:px-6 lg:py-28">
        <div className="text-center">
          <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-terracotta">Questions</p>
          <h2 className="mt-2 font-serif text-4xl tracking-tight text-ink sm:text-[44px]">Frequently asked</h2>
        </div>
        <div className="mt-10 divide-y divide-border rounded-2xl border border-border bg-surface">
          {FAQ_ITEMS.map((item, idx) => (
            <div key={item.q}>
              <button
                type="button"
                aria-expanded={openFaq === idx}
                onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                className="flex w-full items-center justify-between gap-4 px-6 py-5 text-left font-serif text-xl text-ink transition-colors hover:bg-sand/40"
              >
                {item.q}
                <ChevronDown className={`h-4 w-4 shrink-0 text-terracotta transition-transform duration-200 ${openFaq === idx ? "rotate-180" : ""}`} />
              </button>
              {openFaq === idx && (
                <div className="bg-sand/30 px-6 pb-5 pt-1 text-sm leading-relaxed text-muted">
                  {item.a}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* Editorial Footer */}
      <footer id="contact" className="bg-obsidian text-white/75 safe-pb">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-10">
          <div className="grid gap-10 md:grid-cols-12">
            <div className="md:col-span-6">
              <BrandLogo tone="dark" />
              <p className="mt-4 max-w-sm text-sm leading-relaxed text-white/60">
                Your Next Journey, Planned by Intelligence. Transparent multi-agent travel planning backed by verified sources and modern security.
              </p>
              <div className="mt-6">
                <Link href="/dashboard/trips/new">
                  <Button variant="teal" size="md">Create Your First Trip <ArrowRight className="h-4 w-4" /></Button>
                </Link>
              </div>
            </div>
            <div className="md:col-span-3">
              <h3 className="font-mono text-[11px] uppercase tracking-[0.12em] text-white">Explore</h3>
              <ul className="mt-4 space-y-2.5 text-sm">
                <li><a href="#destinations" className="hover:text-white">Destinations</a></li>
                <li><a href="#how-it-works" className="hover:text-white">How It Works</a></li>
                <li><a href="#features" className="hover:text-white">Features</a></li>
                <li><Link href="/login" className="hover:text-white">Sign In</Link></li>
              </ul>
            </div>
            <div className="md:col-span-3">
              <h3 className="font-mono text-[11px] uppercase tracking-[0.12em] text-white">Trust</h3>
              <ul className="mt-4 space-y-2.5 text-sm text-white/60">
                <li>hello@meridian-travel.example</li>
                <li>Privacy & GDPR Data Export</li>
                <li>Source Transparency Policy</li>
              </ul>
            </div>
          </div>

          <div className="mt-14 border-t border-white/10 pt-8">
            <p className="font-serif text-[clamp(3rem,10vw,7.5rem)] leading-none tracking-[-0.04em] text-white/[0.08] select-none">
              Meridian
            </p>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-white/45">
              <span>© {new Date().getFullYear()} Meridian AI Travel Platform.</span>
              <span>Sample reviews shown for preview.</span>
            </div>
          </div>
        </div>
      </footer>
    </main>
  );
}
