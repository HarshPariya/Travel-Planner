import { z } from "zod";
import { cleanText } from "@/lib/security/sanitize";
import { safeExternalUrl } from "@/lib/utils/format";

const safeStr = (min: number, max: number) =>
  z.string().trim().min(min).max(max).transform((v) => cleanText(v, max));

const safeHttpUrl = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .refine((v) => safeExternalUrl(v) !== null, "Must be a valid http(s) URL without embedded credentials.");

export const BUDGET_TIERS = [
  "economy",
  "low-budget",
  "mid-range",
  "premium",
  "luxury",
  "ultra-luxury",
  "custom",
] as const;

export const ACCOMMODATION_TYPES = [
  "hotel",
  "resort",
  "hostel",
  "apartment",
  "villa",
  "homestay",
  "other",
] as const;

export const STAY_AMENITIES = [
  "Pool",
  "Free Breakfast",
  "Wi-Fi",
  "Parking",
  "Beachfront",
  "Spa",
  "Airport Transfer",
  "Air Conditioning",
  "Gym",
  "Pet-friendly",
] as const;

export const TRANSPORT_MODES = [
  "flight",
  "train",
  "bus",
  "car",
  "taxi",
  "rental",
  "public-transit",
  "walking",
] as const;

export const TRAVEL_CLASSES = [
  "economy",
  "premium-economy",
  "business",
  "first",
  "train-ac-sleeper",
  "train-chair-car",
] as const;

export const DEPARTURE_TIMES = ["flexible", "morning", "afternoon", "evening", "overnight"] as const;

export const COMPANION_TYPES = ["solo", "couple", "family", "friends", "business"] as const;

export const INTEREST_OPTIONS = [
  "adventure",
  "nature",
  "mountains",
  "beaches",
  "history",
  "shopping",
  "food",
  "nightlife",
  "family",
  "culture",
  "photography",
  "relaxation",
] as const;

export const MEAL_TAGS = [
  "Pure Veg",
  "Jain",
  "Vegan",
  "Non-Veg",
  "Halal",
  "Gluten-Free",
  "Local Street Food",
  "Fine Dining",
] as const;

export const tripInputSchema = z
  .object({
    title: safeStr(2, 120).optional(),
    origin: safeStr(2, 100),
    destinations: z.array(safeStr(2, 100)).min(1, "Add at least one destination").max(6),
    tripType: z.enum(["one-way", "round-trip"]).default("round-trip"),
    flexibleDestination: z.boolean().default(false),
    departureDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD"),
    returnDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD").optional().or(z.literal("")),
    flexibleDates: z.boolean().default(false),
    adults: z.coerce.number().int().min(1).max(20).default(2),
    children: z.coerce.number().int().min(0).max(15).default(0),
    infants: z.coerce.number().int().min(0).max(10).default(0),
    companionType: z.enum(COMPANION_TYPES).default("couple"),
    rooms: z.coerce.number().int().min(1).max(10).default(1),
    roomSharingPreference: z.enum(["private", "shared", "family-suite", "connecting"]).default("private"),
    budgetTier: z.enum(BUDGET_TIERS).default("mid-range"),
    budgetMode: z.enum(["total", "per-person", "daily"]).default("total"),
    budgetAmount: z.coerce.number().positive().max(1_000_000).optional(),
    currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).default("USD"),
    budgetIncludes: z
      .object({
        transportation: z.boolean().default(true),
        hotels: z.boolean().default(true),
        food: z.boolean().default(true),
        activities: z.boolean().default(true),
      })
      .default({ transportation: true, hotels: true, food: true, activities: true }),
    accommodationType: z.enum(ACCOMMODATION_TYPES).default("hotel"),
    hasBookedHotel: z.boolean().default(false),
    bookedHotelName: safeStr(0, 140).optional().default(""),
    starRatingPreference: z.coerce.number().int().min(2).max(7).default(4),
    preferredArea: safeStr(0, 120).optional().default(""),
    stayAmenities: z.array(safeStr(2, 40)).max(10).default([]),
    transportPreferences: z.array(z.enum(TRANSPORT_MODES)).min(1).max(8).default(["flight", "public-transit"]),
    travelClass: z.enum(TRAVEL_CLASSES).default("economy"),
    departureTimePreference: z.enum(DEPARTURE_TIMES).default("flexible"),
    preferNonStop: z.boolean().default(false),
    interests: z.array(z.enum(INTEREST_OPTIONS)).min(1).max(12).default(["culture", "food"]),
    mustVisitPlaces: z.array(safeStr(1, 100)).max(12).default([]),
    foodPreferences: safeStr(0, 240).optional().default(""),
    travelStyle: z.enum(["relaxed", "balanced", "fast-paced"]).default("balanced"),
    specialRequirements: safeStr(0, 500).optional().default(""),
  })
  .refine(
    (v) => v.tripType === "one-way" || !v.returnDate || v.returnDate >= v.departureDate,
    { message: "Return date must be on or after departure date.", path: ["returnDate"] },
  );

export type TripInput = z.infer<typeof tripInputSchema>;

export const chatMessageSchema = z.object({
  message: safeStr(2, 1200),
});

export const budgetUpdateSchema = z.object({
  budgetTier: z.enum(BUDGET_TIERS).optional(),
  budgetMode: z.enum(["total", "per-person", "daily"]).optional(),
  budgetAmount: z.coerce.number().positive().max(1_000_000),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).default("USD"),
});

export const bookingIntentSchema = z.object({
  itemType: z.enum(["hotel", "transport"]),
  itemId: safeStr(1, 120),
  itemTitle: safeStr(2, 180),
  provider: safeStr(2, 80),
  quotedPrice: z.coerce.number().nonnegative().max(1_000_000),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).default("USD"),
  bookingUrl: safeHttpUrl(600).optional(),
  idempotencyKey: z.string().trim().min(8).max(100),
  confirmedByUser: z.boolean().default(false),
});

export const profileUpdateSchema = z.object({
  name: safeStr(2, 80).optional(),
  homeCity: safeStr(0, 100).optional(),
  preferredCurrency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).optional(),
  preferredTravelStyle: z.enum(["relaxed", "balanced", "fast-paced"]).optional(),
  dietaryNotes: safeStr(0, 200).optional(),
  onboarded: z.boolean().optional(),
});

export const savedPlaceSchema = z.object({
  kind: z.enum(["destination", "hotel", "attraction", "restaurant"]),
  title: safeStr(2, 160),
  location: safeStr(2, 160),
  imageUrl: safeHttpUrl(500).optional(),
  sourceUrl: safeHttpUrl(500).optional(),
  priceHint: z.number().nonnegative().max(1_000_000).optional(),
  currency: z.string().trim().toUpperCase().regex(/^[A-Z]{3}$/).optional(),
  notes: safeStr(0, 300).optional(),
});
