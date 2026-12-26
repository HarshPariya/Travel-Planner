/** Next.js server startup hook — initializes safe DNS before route modules load. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { ensureSrvDnsIfLoopback } = await import("@/lib/db/dns");
    ensureSrvDnsIfLoopback();
  }
}
