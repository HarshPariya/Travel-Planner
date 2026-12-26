import mongoose, { Schema, type Model, type InferSchemaType } from "mongoose";

function defModel<T extends Schema>(name: string, schema: T, collection: string): Model<InferSchemaType<T>> {
  return (mongoose.models[name] as Model<InferSchemaType<T>>) || mongoose.model(name, schema, collection);
}

const opts = { timestamps: true, versionKey: false } as const;

// 1-3: Auth.js collections (users, accounts, sessions)
const userSchema = new Schema(
  {
    name: String,
    email: { type: String, unique: true, sparse: true, index: true },
    emailVerified: Date,
    image: String,
    role: { type: String, enum: ["user", "admin"], default: "user" },
    onboarded: { type: Boolean, default: false },
    homeCity: String,
    preferredCurrency: { type: String, default: "USD" },
    preferredTravelStyle: { type: String, enum: ["relaxed", "balanced", "fast-paced"], default: "balanced" },
    dietaryNotes: String,
  },
  opts,
);

const accountSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, required: true, index: true },
    type: { type: String, required: true },
    provider: { type: String, required: true },
    providerAccountId: { type: String, required: true },
    refresh_token: String,
    access_token: String,
    expires_at: Number,
    token_type: String,
    scope: String,
    id_token: String,
    session_state: String,
  },
  opts,
);
accountSchema.index({ provider: 1, providerAccountId: 1 }, { unique: true });

const sessionSchema = new Schema(
  {
    sessionToken: { type: String, required: true, unique: true },
    userId: { type: Schema.Types.ObjectId, required: true, index: true },
    expires: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  },
  opts,
);

// 4-5: Trips & Preferences
const tripSchema = new Schema(
  {
    userId: { type: String, required: true, index: true },
    title: { type: String, required: true, maxlength: 140 },
    origin: { type: String, required: true },
    destinations: { type: [String], required: true },
    departureDate: { type: String, required: true },
    returnDate: String,
    totalDays: { type: Number, required: true, min: 1 },
    status: {
      type: String,
      enum: ["draft", "queued", "planning", "completed", "incomplete", "partial", "partially_completed", "failed", "cancelled"],
      default: "draft",
      index: true,
    },
    currentRunId: String,
    latestVersion: { type: Number, default: 0 },
    summary: String,
    currency: { type: String, default: "USD" },
    estimatedTotal: { type: Number, default: 0 },
    budgetAmount: Number,
    coverImage: String,
    warnings: { type: [String], default: [] },
  },
  opts,
);
tripSchema.index({ userId: 1, createdAt: -1 });

const tripPreferenceSchema = new Schema(
  {
    tripId: { type: String, required: true, unique: true },
    userId: { type: String, required: true, index: true },
    input: { type: Schema.Types.Mixed, required: true },
  },
  opts,
);

// 6-8: Versioned Itineraries, Hotels, Transport Offers
const itinerarySchema = new Schema(
  {
    tripId: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    version: { type: Number, required: true },
    label: { type: String, default: "Initial AI plan" },
    plan: { type: Schema.Types.Mixed, required: true },
    restoredFromVersion: Number,
  },
  opts,
);
itinerarySchema.index({ tripId: 1, version: -1 }, { unique: true });

const hotelSchema = new Schema(
  {
    tripId: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    externalId: { type: String, required: true },
    name: { type: String, required: true },
    location: String,
    pricePerNight: { type: Number, default: 0 },
    totalPrice: { type: Number, default: 0 },
    currency: { type: String, default: "USD" },
    starRating: Number,
    starRatingVerified: { type: Boolean, default: false },
    reviewScore: Number,
    reviewCount: Number,
    amenities: { type: [String], default: [] },
    verificationStatus: {
      type: String,
      enum: ["live_verified", "research_result", "estimated", "not_verified"],
      default: "not_verified",
    },
    provider: String,
    sourceUrl: String,
    retrievedAt: { type: Date, default: Date.now },
    raw: Schema.Types.Mixed,
  },
  opts,
);
hotelSchema.index({ tripId: 1, externalId: 1 }, { unique: true });

const transportationOfferSchema = new Schema(
  {
    tripId: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    externalId: { type: String, required: true },
    mode: { type: String, required: true },
    carrier: String,
    origin: String,
    destination: String,
    durationMinutes: Number,
    price: Number,
    currency: { type: String, default: "USD" },
    verificationStatus: {
      type: String,
      enum: ["live_verified", "research_result", "estimated", "not_verified"],
      default: "not_verified",
    },
    provider: String,
    sourceUrl: String,
    retrievedAt: { type: Date, default: Date.now },
    raw: Schema.Types.Mixed,
  },
  opts,
);
transportationOfferSchema.index({ tripId: 1, externalId: 1 }, { unique: true });

// 9: Saved Places
const savedPlaceSchema = new Schema(
  {
    userId: { type: String, required: true, index: true },
    kind: { type: String, enum: ["destination", "hotel", "attraction", "restaurant"], required: true },
    title: { type: String, required: true },
    location: { type: String, required: true },
    imageUrl: String,
    sourceUrl: String,
    priceHint: Number,
    currency: { type: String, default: "USD" },
    notes: String,
  },
  opts,
);
savedPlaceSchema.index({ userId: 1, kind: 1, title: 1 }, { unique: true });

// 10-12: Agent Runs, Events, Conversations
const agentRunSchema = new Schema(
  {
    tripId: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    threadId: { type: String, required: true, unique: true },
    status: {
      type: String,
      enum: ["queued", "running", "waiting_for_input", "partially_completed", "completed", "partial", "failed", "cancelled"],
      default: "queued",
      index: true,
    },
    mode: { type: String, enum: ["full", "budget-refresh", "resume"], default: "full" },
    correlationId: { type: String, index: true },
    cancelRequested: { type: Boolean, default: false },
    attemptCount: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 2 },
    leaseOwner: String,
    leaseExpiresAt: { type: Date, index: true },
    heartbeatAt: Date,
    lastCursor: { type: Number, default: 0 },
    completedNodes: { type: [String], default: [] },
    startedAt: Date,
    completedAt: Date,
    errorMessage: String,
    providerSummary: Schema.Types.Mixed,
    usageSummary: Schema.Types.Mixed,
    iterationsUsed: { type: Number, default: 0 },
  },
  opts,
);
agentRunSchema.index({ tripId: 1, createdAt: -1 });

const agentEventSchema = new Schema(
  {
    runId: { type: String, required: true, index: true },
    tripId: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    seq: { type: Number, required: true },
    agent: { type: String, required: true },
    status: { type: String, enum: ["pending", "running", "completed", "warning", "failed"], required: true },
    task: { type: String, required: true },
    summary: String,
    error: String,
    startedAt: Date,
    completedAt: Date,
  },
  opts,
);
agentEventSchema.index({ runId: 1, seq: 1 }, { unique: true });

const conversationSchema = new Schema(
  {
    tripId: { type: String, required: true, index: true },
    userId: { type: String, required: true, index: true },
    role: { type: String, enum: ["user", "assistant"], required: true },
    content: { type: String, required: true, maxlength: 4000 },
    appliedVersion: Number,
    scopedAgents: { type: [String], default: [] },
  },
  opts,
);
conversationSchema.index({ tripId: 1, createdAt: 1 });

// 13-14: Booking Intents & Bookings (NO raw card data ever!)
const bookingIntentSchema = new Schema(
  {
    userId: { type: String, required: true, index: true },
    tripId: { type: String, required: true, index: true },
    idempotencyKey: { type: String, required: true, unique: true },
    itemType: { type: String, enum: ["hotel", "transport"], required: true },
    itemId: { type: String, required: true },
    itemTitle: { type: String, required: true },
    provider: { type: String, required: true },
    quotedPrice: { type: Number, required: true },
    revalidatedPrice: Number,
    currency: { type: String, default: "USD" },
    bookingUrl: String,
    availabilityStatus: { type: String, enum: ["pending", "revalidated", "redirect_ready", "unavailable"], default: "pending" },
    confirmedByUser: { type: Boolean, default: false },
    confirmedAt: Date,
    status: { type: String, enum: ["draft", "awaiting_confirmation", "redirect_issued", "cancelled"], default: "draft" },
  },
  opts,
);

const bookingSchema = new Schema(
  {
    userId: { type: String, required: true, index: true },
    tripId: { type: String, required: true, index: true },
    intentId: { type: String, required: true, unique: true },
    provider: { type: String, required: true },
    providerReference: { type: String, required: true },
    status: { type: String, enum: ["pending_provider", "confirmed", "cancelled"], default: "pending_provider" },
    amount: { type: Number, required: true },
    currency: { type: String, default: "USD" },
    confirmedAt: Date,
  },
  opts,
);

// 15-17: Provider Cache (TTL), Notifications, Audit Logs
const providerCacheSchema = new Schema(
  {
    cacheKey: { type: String, required: true, unique: true },
    provider: { type: String, required: true, index: true },
    payload: { type: Schema.Types.Mixed, required: true },
    retrievedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  },
  opts,
);

const notificationSchema = new Schema(
  {
    userId: { type: String, required: true, index: true },
    title: { type: String, required: true },
    body: { type: String, required: true },
    kind: { type: String, enum: ["info", "success", "warning"], default: "info" },
    read: { type: Boolean, default: false },
    href: String,
  },
  opts,
);
notificationSchema.index({ userId: 1, read: 1, createdAt: -1 });

const auditLogSchema = new Schema(
  {
    userId: { type: String, index: true },
    action: { type: String, required: true, index: true },
    resource: String,
    resourceId: String,
    severity: { type: String, enum: ["info", "warn", "security"], default: "info" },
    ip: String,
    meta: Schema.Types.Mixed,
  },
  opts,
);
auditLogSchema.index({ createdAt: -1 });

// 18-21: V2 Reservations (manual/user-reported + future provider-confirmed), Usage Accounting, Replan Proposals, Collaborators
const reservationSchema = new Schema(
  {
    userId: { type: String, required: true, index: true },
    tripId: { type: String, required: true, index: true },
    kind: { type: String, enum: ["hotel", "flight", "train", "bus", "activity", "other"], required: true },
    title: { type: String, required: true, maxlength: 180 },
    provider: { type: String, required: true, maxlength: 100 },
    bookingReference: { type: String, maxlength: 80 },
    status: {
      type: String,
      enum: ["recommended", "selected", "booking_link", "booking_initiated", "booking_confirmed", "booking_cancelled"],
      default: "booking_confirmed",
      index: true,
    },
    verificationSource: { type: String, enum: ["user_reported", "provider_verified"], default: "user_reported" },
    checkInOrStart: String,
    checkOutOrEnd: String,
    cancellationDeadline: String,
    amountPaid: { type: Number, default: 0, min: 0 },
    currency: { type: String, default: "INR" },
    bookingUrl: String,
    notes: { type: String, maxlength: 400 },
  },
  opts,
);
reservationSchema.index({ tripId: 1, userId: 1, createdAt: -1 });

const usageRecordSchema = new Schema(
  {
    userId: { type: String, required: true, index: true },
    tripId: String,
    runId: { type: String, index: true },
    correlationId: String,
    provider: { type: String, required: true, index: true },
    model: String,
    inputTokens: { type: Number, default: 0 },
    outputTokens: { type: Number, default: 0 },
    toolCalls: { type: Number, default: 0 },
    searchRequests: { type: Number, default: 0 },
    mapsRequests: { type: Number, default: 0 },
    retryCount: { type: Number, default: 0 },
    durationMs: { type: Number, default: 0 },
    estimatedCostUsd: { type: Number, default: 0 },
    ok: { type: Boolean, default: true },
  },
  opts,
);
usageRecordSchema.index({ userId: 1, createdAt: -1 });
usageRecordSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 120 });

const replanProposalSchema = new Schema(
  {
    userId: { type: String, required: true, index: true },
    tripId: { type: String, required: true, index: true },
    baseVersion: { type: Number, required: true },
    trigger: { type: String, required: true },
    summary: { type: String, required: true },
    affectedDays: { type: [Number], default: [] },
    unaffectedDays: { type: [Number], default: [] },
    changes: { type: [Schema.Types.Mixed], default: [] },
    reservationImpacts: { type: [String], default: [] },
    costDelta: { type: Number, default: 0 },
    travelMinutesDelta: { type: Number, default: 0 },
    proposedPlan: { type: Schema.Types.Mixed, required: true },
    status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending", index: true },
    expiresAt: { type: Date, required: true, index: { expireAfterSeconds: 0 } },
  },
  opts,
);

const tripCollaboratorSchema = new Schema(
  {
    tripId: { type: String, required: true, index: true },
    ownerId: { type: String, required: true, index: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    userId: String,
    role: { type: String, enum: ["editor", "viewer"], default: "viewer" },
    status: { type: String, enum: ["invited", "accepted", "revoked"], default: "invited" },
    invitedBy: { type: String, required: true },
  },
  opts,
);
tripCollaboratorSchema.index({ tripId: 1, email: 1 }, { unique: true });

export const Models = {
  User: defModel("User", userSchema, "users"),
  Account: defModel("Account", accountSchema, "accounts"),
  Session: defModel("Session", sessionSchema, "sessions"),
  Trip: defModel("Trip", tripSchema, "trips"),
  TripPreference: defModel("TripPreference", tripPreferenceSchema, "tripPreferences"),
  Itinerary: defModel("Itinerary", itinerarySchema, "itineraries"),
  Hotel: defModel("Hotel", hotelSchema, "hotels"),
  TransportationOffer: defModel("TransportationOffer", transportationOfferSchema, "transportationOffers"),
  SavedPlace: defModel("SavedPlace", savedPlaceSchema, "savedPlaces"),
  AgentRun: defModel("AgentRun", agentRunSchema, "agentRuns"),
  AgentEvent: defModel("AgentEvent", agentEventSchema, "agentEvents"),
  Conversation: defModel("Conversation", conversationSchema, "conversations"),
  BookingIntent: defModel("BookingIntent", bookingIntentSchema, "bookingIntents"),
  Booking: defModel("Booking", bookingSchema, "bookings"),
  ProviderCache: defModel("ProviderCache", providerCacheSchema, "providerCache"),
  Notification: defModel("Notification", notificationSchema, "notifications"),
  AuditLog: defModel("AuditLog", auditLogSchema, "auditLogs"),
  Reservation: defModel("Reservation", reservationSchema, "reservations"),
  UsageRecord: defModel("UsageRecord", usageRecordSchema, "usageRecords"),
  ReplanProposal: defModel("ReplanProposal", replanProposalSchema, "replanProposals"),
  TripCollaborator: defModel("TripCollaborator", tripCollaboratorSchema, "tripCollaborators"),
};
