import { describe, expect, it } from "vitest";
import { render, screen } from "@testing-library/react";
import { LandingContent, LandingNavbar } from "@/components/landing/LandingSections";
import { VerificationBadge } from "@/components/ui/primitives";

describe("UI components", () => {
  it("renders landing hero headline, CTAs, and clearly labeled demo testimonials", () => {
    render(
      <>
        <LandingNavbar />
        <LandingContent />
      </>,
    );
    expect(screen.getByRole("heading", { name: /Your Next Journey, Planned by Intelligence/i })).toBeInTheDocument();
    expect(screen.getAllByText(/Start Planning/i).length).toBeGreaterThan(0);
    expect(screen.getByText(/Sample traveler stories/i)).toBeInTheDocument();
  });

  it("renders distinct verification badges honestly", () => {
    render(
      <>
        <VerificationBadge status="live_verified" />
        <VerificationBadge status="research_result" />
        <VerificationBadge status="estimated" />
        <VerificationBadge status="not_verified" />
      </>,
    );
    expect(screen.getByText("Live verified")).toBeInTheDocument();
    expect(screen.getByText("Research result")).toBeInTheDocument();
    expect(screen.getByText("Estimated")).toBeInTheDocument();
    expect(screen.getByText("Not verified")).toBeInTheDocument();
  });
});
