const DESTINATION_TIMEZONES: Array<{ re: RegExp; tz: string }> = [
  { re: /\b(india|goa|mumbai|delhi|ahmedabad|surat|jaipur|udaipur|kerala|kochi|munnar|manali|shimla|leh|ladakh|varanasi|agra|bengaluru|bangalore|hyderabad|chennai|pune|kolkata|amritsar)\b/i, tz: "Asia/Kolkata" },
  { re: /\b(japan|tokyo|kyoto|osaka|sapporo|nara|hiroshima)\b/i, tz: "Asia/Tokyo" },
  { re: /\b(bali|denpasar|ubud)\b/i, tz: "Asia/Makassar" },
  { re: /\b(jakarta|yogyakarta)\b/i, tz: "Asia/Jakarta" },
  { re: /\b(dubai|abu dhabi|uae)\b/i, tz: "Asia/Dubai" },
  { re: /\b(singapore)\b/i, tz: "Asia/Singapore" },
  { re: /\b(bangkok|phuket|thailand|chiang mai|krabi)\b/i, tz: "Asia/Bangkok" },
  { re: /\b(london|edinburgh|uk|united kingdom)\b/i, tz: "Europe/London" },
  { re: /\b(paris|france|swiss|switzerland|zurich|zermatt|rome|italy|milan|spain|barcelona|madrid|germany|berlin|amsterdam)\b/i, tz: "Europe/Paris" },
  { re: /\b(santorini|athens|greece)\b/i, tz: "Europe/Athens" },
  { re: /\b(new york|nyc|miami|boston|orlando)\b/i, tz: "America/New_York" },
  { re: /\b(los angeles|san francisco|seattle|las vegas)\b/i, tz: "America/Los_Angeles" },
  { re: /\b(sydney|melbourne|australia)\b/i, tz: "Australia/Sydney" },
];

export function resolveDestinationTimezone(destination: string): string {
  const match = DESTINATION_TIMEZONES.find((row) => row.re.test(destination));
  return match?.tz ?? "UTC";
}

export function formatTimeInTimezone(date: Date, timeZone: string): { dateIso: string; timeLabel: string; tzLabel: string } {
  try {
    const dateIso = new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
    const timeLabel = new Intl.DateTimeFormat("en-US", { timeZone, hour: "2-digit", minute: "2-digit", hour12: true }).format(date);
    const tzPart = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "short" }).formatToParts(date).find((p) => p.type === "timeZoneName")?.value ?? timeZone;
    return { dateIso, timeLabel, tzLabel: tzPart };
  } catch {
    return { dateIso: date.toISOString().slice(0, 10), timeLabel: date.toISOString().slice(11, 16), tzLabel: "UTC" };
  }
}
