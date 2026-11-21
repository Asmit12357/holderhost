import "server-only";
import { createHmac, createHash, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
function secret() {
  const s = process.env.ADMIN_PASSWORD;
  if (!s || s.length < 16)
    throw new Error("Set ADMIN_PASSWORD to at least 16 characters.");
  return s;
}
function equal(a: string, b: string) {
  return timingSafeEqual(
    createHash("sha256").update(a).digest(),
    createHash("sha256").update(b).digest(),
  );
}
function sign(s: string) {
  return createHmac("sha256", secret()).update(s).digest("hex");
}
export function validPassword(p: string) {
  return equal(p, secret());
}
export function session() {
  const expires = String(Date.now() + 8 * 60 * 60 * 1000);
  return `${expires}.${sign(expires)}`;
}
export async function isAdmin() {
  const token = (await cookies()).get("hh_admin")?.value;
  if (!token) return false;
  const [exp, mac] = token.split(".");
  return !!mac && Number(exp) > Date.now() && equal(mac, sign(exp));
}
export async function requireAdmin() {
  if (!(await isAdmin())) throw new Error("Admin authentication required.");
}
export function sameOrigin(req: Request) {
  if (req.headers.get("origin") !== new URL(req.url).origin)
    throw new Error("Same-origin request required.");
}
