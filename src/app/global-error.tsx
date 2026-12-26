"use client";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          minHeight: "100dvh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: "#FAF8F4",
          color: "#1A1815",
          fontFamily: "system-ui, -apple-system, sans-serif",
          padding: "1.5rem",
        }}
      >
        <div
          style={{
            maxWidth: "26rem",
            width: "100%",
            textAlign: "center",
            background: "#FFFFFF",
            border: "1px solid #E5DFD3",
            borderRadius: "1rem",
            padding: "2rem",
          }}
        >
          <h1 style={{ fontSize: "1.5rem", margin: 0 }}>Something went wrong</h1>
          <p style={{ fontSize: "0.875rem", color: "#665F55", marginTop: "0.75rem", lineHeight: 1.5 }}>
            An unexpected interruption occurred. Your saved trips and preferences remain safe.
          </p>
          <button
            type="button"
            onClick={reset}
            style={{
              marginTop: "1.25rem",
              background: "#C45D3A",
              color: "#FFFFFF",
              border: "none",
              borderRadius: "9999px",
              padding: "0.65rem 1.5rem",
              fontSize: "0.875rem",
              fontWeight: 500,
              cursor: "pointer",
            }}
          >
            Reload Meridian
          </button>
        </div>
      </body>
    </html>
  );
}
