import { LandingContent, LandingNavbar } from "@/components/landing/LandingSections";
import { FAQ_ITEMS } from "@/components/landing/data";
import { optionalUser } from "@/lib/auth/session";

export const dynamic = "force-dynamic";

export default async function LandingPage() {
  const user = await optionalUser();
  const baseUrl = (process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000").replace(/\/$/, "");

  const jsonLd = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "SoftwareApplication",
        name: "Meridian AI Travel Planner",
        applicationCategory: "TravelApplication",
        operatingSystem: "Web",
        url: baseUrl,
        description:
          "Multi-agent AI travel planning platform coordinating 10 specialized agents for research, routes, hotels, realistic budgets, and itineraries.",
      },
      {
        "@type": "FAQPage",
        mainEntity: FAQ_ITEMS.map((item) => ({
          "@type": "Question",
          name: item.q,
          acceptedAnswer: { "@type": "Answer", text: item.a },
        })),
      },
    ],
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
      />
      <LandingNavbar isLoggedIn={Boolean(user)} />
      <LandingContent />
    </>
  );
}
