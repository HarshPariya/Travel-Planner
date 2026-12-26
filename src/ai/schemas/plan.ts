import { z } from "zod";

export const verificationStatusSchema = z.enum([
  "live_verified",
  "research_result",
  "estimated",
  "not_verified",
]);

export type VerificationStatus = z.infer<typeof verificationStatusSchema>;

export const sourceRefSchema = z.object({
  id: z.string(),
  title: z.string(),
  url: z.string().url(),
  domain: z.string(),
  category: z.enum(["destination", "hotel", "transport", "activity", "food", "weather", "route", "currency"]),
  provider: z.string(),
  retrievedAt: z.string(),
  status: verificationStatusSchema,
});

export const requirementsSchema = z.object({
  origin: z.string(),
  destinations: z.array(z.string()).min(1),
  tripType: z.enum(["one-way", "round-trip"]).default("round-trip"),
  departureDate: z.string(),
  returnDate: z.string().optional(),
  totalDays: z.number().int().min(1).max(30),
  travelersTotal: z.number().int().min(1),
  adults: z.number().int().min(1),
  children: z.number().int().min(0),
  infants: z.number().int().min(0),
  companionType: z.string().default("couple"),
  rooms: z.number().int().min(1),
  currency: z.string(),
  normalizedBudgetTotal: z.number().nonnegative().optional(),
  budgetTier: z.string(),
  starRatingPreference: z.number().int().min(2).max(7).default(4),
  starRatingNote: z.string(),
  accommodationType: z.string(),
  hasBookedHotel: z.boolean().default(false),
  bookedHotelName: z.string().optional(),
  preferredArea: z.string().optional(),
  stayAmenities: z.array(z.string()).default([]),
  transportPreferences: z.array(z.string()),
  travelClass: z.string().default("economy"),
  departureTimePreference: z.string().default("flexible"),
  preferNonStop: z.boolean().default(false),
  interests: z.array(z.string()),
  mustVisitPlaces: z.array(z.string()).default([]),
  foodPreferences: z.string().optional(),
  travelStyle: z.string(),
  missingInfo: z.array(z.string()).default([]),
  summary: z.string(),
});

export const destinationInfoSchema = z.object({
  name: z.string(),
  overview: z.string(),
  highlights: z.array(z.string()),
  localExperiences: z.array(z.string()),
  seasonalTips: z.array(z.string()),
  nearbyAttractions: z.array(z.string()),
  verificationStatus: verificationStatusSchema,
  retrievedAt: z.string(),
});

export const transportOptionSchema = z.object({
  id: z.string(),
  mode: z.string(),
  carrier: z.string(),
  origin: z.string(),
  destination: z.string(),
  durationMinutes: z.number().nonnegative(),
  price: z.number().nonnegative().nullable(),
  currency: z.string(),
  notes: z.string(),
  bookingUrl: z.string().url().optional(),
  provider: z.string(),
  verificationStatus: verificationStatusSchema,
  retrievedAt: z.string(),
});

export const hotelOptionSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.string(),
  location: z.string(),
  lat: z.number().optional(),
  lng: z.number().optional(),
  starRating: z.number().min(1).max(7).nullable(),
  starRatingVerified: z.boolean(),
  starRatingNote: z.string().optional(),
  reviewScore: z.number().min(0).max(10).nullable(),
  reviewCount: z.number().int().nonnegative().nullable(),
  pricePerNight: z.number().nonnegative().nullable(),
  totalEstimatedPrice: z.number().nonnegative().nullable(),
  currency: z.string(),
  amenities: z.array(z.string()),
  roomType: z.string(),
  guestCapacity: z.number().int().positive(),
  cancellationPolicy: z.string(),
  provider: z.string(),
  bookingUrl: z.string().url().optional(),
  verificationStatus: verificationStatusSchema,
  retrievedAt: z.string(),
});

export const activityOrFoodSchema = z.object({
  id: z.string(),
  kind: z.enum(["attraction", "restaurant", "experience"]),
  name: z.string(),
  destination: z.string(),
  area: z.string(),
  description: z.string(),
  durationMinutes: z.number().int().positive(),
  estimatedCost: z.number().nonnegative(),
  currency: z.string(),
  lat: z.number().optional(),
  lng: z.number().optional(),
  sourceUrl: z.string().url().optional(),
  provider: z.string(),
  verificationStatus: verificationStatusSchema,
  retrievedAt: z.string(),
});

export const routeLegSchema = z.object({
  from: z.string(),
  to: z.string(),
  mode: z.string(),
  distanceKm: z.number().nonnegative(),
  durationMinutes: z.number().nonnegative(),
  polyline: z.string().optional(),
  provider: z.string(),
  verificationStatus: verificationStatusSchema,
  retrievedAt: z.string(),
});

export const weatherReportSchema = z.object({
  location: z.string(),
  dataKind: z.enum(["forecast", "seasonal_estimate", "unavailable"]),
  summary: z.string(),
  tempMinC: z.number().optional(),
  tempMaxC: z.number().optional(),
  advisories: z.array(z.string()).default([]),
  recommendedPacking: z.array(z.string()).default([]),
  conditions: z.array(z.object({ date: z.string(), summary: z.string(), tempC: z.number(), rainChance: z.number().optional() })).default([]),
  source: z.string(),
  retrievedAt: z.string(),
});

export const budgetOptionSchema = z.object({
  tier: z.enum(["economical", "balanced", "premium"]),
  transportation: z.number().nonnegative(),
  accommodation: z.number().nonnegative(),
  food: z.number().nonnegative(),
  activities: z.number().nonnegative(),
  localTravel: z.number().nonnegative(),
  taxesAndFees: z.number().nonnegative(),
  total: z.number().nonnegative(),
  currency: z.string(),
  summary: z.string(),
});

export const budgetBreakdownSchema = z.object({
  currency: z.string(),
  targetBudget: z.number().nonnegative().nullable(),
  estimatedTotal: z.number().nonnegative(),
  remainingBudget: z.number().nullable(),
  withinBudget: z.boolean().nullable(),
  transportation: z.number().nonnegative(),
  accommodation: z.number().nonnegative(),
  food: z.number().nonnegative(),
  activities: z.number().nonnegative(),
  localTravel: z.number().nonnegative(),
  taxesAndFees: z.number().nonnegative(),
  options: z.array(budgetOptionSchema),
  alternatives: z.array(z.string()),
  verificationStatus: verificationStatusSchema,
  note: z.string(),
});

export const itineraryItemSchema = z.object({
  time: z.string().default("09:00"),
  title: z.string(),
  category: z.enum(["transfer", "hotel", "sightseeing", "meal", "activity", "rest"]).default("sightseeing"),
  location: z.string().default(""),
  durationMinutes: z.preprocess((v) => Math.max(15, Math.round(Number(v) || 60)), z.number().int().positive()),
  estimatedCost: z.preprocess((v) => Math.max(0, Math.round(Number(v) || 0)), z.number().nonnegative()),
  currency: z.string().default("INR"),
  notes: z.string().default(""),
  lat: z.number().optional(),
  lng: z.number().optional(),
  verificationStatus: verificationStatusSchema.default("estimated"),
});

export const itineraryDaySchema = z.object({
  dayNumber: z.coerce.number().int().positive(),
  date: z.string(),
  title: z.string(),
  city: z.string(),
  items: z.array(itineraryItemSchema).min(1),
  dailyEstimatedCost: z.coerce.number().nonnegative().default(0),
});

export const verificationReportSchema = z.object({
  passed: z.boolean(),
  checksRun: z.number().int().nonnegative(),
  completenessScore: z.number().int().min(0).max(100).default(0),
  missingSections: z.array(z.string()).default([]),
  warnings: z.array(z.string()),
  limitations: z.array(z.string()),
  flaggedItems: z.array(z.string()),
  verifiedAt: z.string(),
});

/** Versioned final output contract persisted in MongoDB `itineraries`. */
export const travelPlanV1Schema = z.object({
  schemaVersion: z.literal("1.0"),
  generatedAt: z.string(),
  tripSummary: z.string(),
  preferences: requirementsSchema,
  destinations: z.array(destinationInfoSchema),
  transportation: z.array(transportOptionSchema),
  hotels: z.array(hotelOptionSchema),
  attractions: z.array(activityOrFoodSchema),
  restaurants: z.array(activityOrFoodSchema),
  routes: z.array(routeLegSchema),
  weather: z.array(weatherReportSchema),
  budget: budgetBreakdownSchema,
  dailyItinerary: z.array(itineraryDaySchema),
  bookingLinks: z.array(z.object({ label: z.string(), provider: z.string(), url: z.string().url(), itemType: z.enum(["hotel", "transport"]) })),
  sources: z.array(sourceRefSchema),
  verification: verificationReportSchema,
  warnings: z.array(z.string()),
  limitations: z.array(z.string()),
});

export type TravelPlanV1 = z.infer<typeof travelPlanV1Schema>;
export type RequirementsData = z.infer<typeof requirementsSchema>;
export type DestinationInfo = z.infer<typeof destinationInfoSchema>;
export type HotelOption = z.infer<typeof hotelOptionSchema>;
export type TransportOption = z.infer<typeof transportOptionSchema>;
export type ActivityOrFood = z.infer<typeof activityOrFoodSchema>;
export type RouteLeg = z.infer<typeof routeLegSchema>;
export type WeatherReport = z.infer<typeof weatherReportSchema>;
export type BudgetBreakdown = z.infer<typeof budgetBreakdownSchema>;
export type ItineraryDay = z.infer<typeof itineraryDaySchema>;
export type SourceRef = z.infer<typeof sourceRefSchema>;
export type VerificationReport = z.infer<typeof verificationReportSchema>;
