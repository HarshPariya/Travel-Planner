import type { Metadata, Viewport } from "next";
import { JetBrains_Mono, Newsreader, Plus_Jakarta_Sans } from "next/font/google";
import { Providers } from "@/components/providers";
import "./globals.css";

const newsreader = Newsreader({
  subsets: ["latin"],
  style: ["normal", "italic"],
  variable: "--font-newsreader",
  display: "swap",
});

const plusJakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-plus-jakarta",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains-mono",
  display: "swap",
});

const appUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: "Meridian — AI Travel Planner & Multi-Agent Itinerary Studio",
    template: "%s | Meridian",
  },
  description:
    "Plan realistic, source-verified journeys with 10 specialized AI agents. Compare stays, routes, maps, regional budgets, and day-by-day itineraries with full transparency.",
  keywords: [
    "AI travel planner",
    "multi-agent itinerary",
    "trip planning India",
    "Ahmedabad to Goa itinerary",
    "hotel comparison",
    "budget travel optimizer",
  ],
  alternates: { canonical: "/" },
  openGraph: {
    title: "Meridian — Your Next Journey, Planned by Intelligence",
    description: "Discover real destinations, compare stays, map routes, and optimize realistic budgets with 10 specialized AI agents.",
    url: "/",
    siteName: "Meridian",
    type: "website",
    locale: "en_US",
  },
  twitter: {
    card: "summary_large_image",
    title: "Meridian — Your Next Journey, Planned by Intelligence",
    description: "Multi-agent AI travel studio with cited research, live maps, and realistic budgets.",
  },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#171614",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className={`${newsreader.variable} ${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-dvh bg-canvas font-sans text-ink antialiased selection:bg-terracotta/20 selection:text-ink">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
