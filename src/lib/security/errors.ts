import { NextResponse } from "next/server";
import { ZodError } from "zod";
import { redactSecrets } from "@/lib/security/sanitize";

export class AppError extends Error {
  constructor(
    message: string,
    public readonly status = 500,
    public readonly code = "INTERNAL_ERROR",
  ) {
    super(message);
    this.name = "AppError";
  }
}

export function toErrorResponse(err: unknown) {
  if (err instanceof AppError) {
    return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
  }
  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        error: "Invalid request payload.",
        code: "VALIDATION_ERROR",
        issues: err.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
      },
      { status: 400 },
    );
  }
  if (err instanceof RangeError) {
    return NextResponse.json({ error: "Request payload nesting is too deep.", code: "PAYLOAD_TOO_DEEP" }, { status: 400 });
  }
  console.error("[api-error]", err instanceof Error ? redactSecrets(err.message) : "Unknown error");
  return NextResponse.json({ error: "An unexpected server error occurred.", code: "INTERNAL_ERROR" }, { status: 500 });
}

/** Reject oversized JSON payloads before parsing. */
export async function readJsonBody<T = unknown>(req: Request, maxBytes = 64_000): Promise<T> {
  const len = Number(req.headers.get("content-length") ?? 0);
  if (len > maxBytes) throw new AppError("Request payload too large.", 413, "PAYLOAD_TOO_LARGE");
  const text = await req.text();
  if (text.length > maxBytes) throw new AppError("Request payload too large.", 413, "PAYLOAD_TOO_LARGE");
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new AppError("Malformed JSON body.", 400, "BAD_JSON");
  }
}
