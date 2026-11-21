export function sameOrigin(req: Request) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (!origin || !host) throw new Error("Same-origin request required.");
  let parsed: URL;
  try { parsed = new URL(origin); } catch { throw new Error("Same-origin request required."); }
  // Next may normalize req.url to localhost; Host retains the browser-facing authority.
  if (parsed.origin !== origin || parsed.host !== host ||
      !["http:", "https:"].includes(parsed.protocol) ||
      (process.env.NODE_ENV === "production" && parsed.protocol !== "https:")) {
    throw new Error("Same-origin request required.");
  }
}
