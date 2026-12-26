import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Meridian — AI Travel Planner",
    short_name: "Meridian",
    description: "Plan realistic, verified journeys with personalized itineraries, stays, maps, and budgets.",
    start_url: "/",
    display: "standalone",
    background_color: "#FAF8F4",
    theme_color: "#171614",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
