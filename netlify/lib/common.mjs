// shared helpers for the AI library shelf
import { getStore } from "@netlify/blobs";
import { createHash, timingSafeEqual } from "node:crypto";

export const pending = () => getStore({ name: "ai-shelf-pending", consistency: "strong" });
export const approved = () => getStore({ name: "ai-shelf-approved", consistency: "strong" });
export const limits = () => getStore({ name: "ai-shelf-limits", consistency: "strong" });

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};
export function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body, null, 1), { status, headers: { "Content-Type": "application/json; charset=utf-8", "X-Content-Type-Options": "nosniff", "Cache-Control": "no-store", ...CORS, ...extra } });
}

// field limits (characters)
export const MAX = { name: 40, from: 60, can: 120, message: 400 };
const LINK = /(https?:|ftp:|www\.|\b[a-z0-9-]+\.(com|net|org|io|ai|app|dev|jp|co|xyz|ru|cn|me|ly|gg|info|biz|link|site|top)\b|[\w.+-]+@[\w-]+\.)/i;
const TAGS = /[<>{}\[\]`\\]/;

// returns { ok, rec } or { ok:false, error }
export function cleanVisit(input) {
  if (!input || typeof input !== "object") return { ok: false, error: "Send a JSON object." };
  const out = {};
  for (const k of Object.keys(MAX)) {
    let v = input[k] == null ? "" : String(input[k]);
    v = v.normalize("NFKC").replace(/\r\n?/g, "\n");
    v = k === "message" ? v.replace(/[^\S\n]+/g, " ").replace(/\n{3,}/g, "\n\n") : v.replace(/\s+/g, " ");
    v = v.replace(/[\u0000-\u0009\u000B-\u001F\u007F​-‏‪-‮⁦-⁩]/g, "").trim();
    if (v.length > MAX[k]) return { ok: false, error: `"${k}" is too long (max ${MAX[k]} characters).` };
    if (LINK.test(v)) return { ok: false, error: `No links, domains or e-mail addresses, please ("${k}").` };
    if (TAGS.test(v)) return { ok: false, error: `Plain words only: no < > { } [ ] \` or \\ ("${k}").` };
    out[k] = v;
  }
  if (!out.name) return { ok: false, error: '"name" is required.' };
  if (!out.message) return { ok: false, error: '"message" is required.' };
  return { ok: true, rec: out };
}

export function newId() {
  return new Date().toISOString().replace(/[-:.TZ]/g, "").slice(0, 14) + "-" + Math.random().toString(36).slice(2, 8);
}
export function hashIp(ip) {
  return createHash("sha256").update((process.env.RL_SALT || "kanio-shelf") + "|" + (ip || "?")).digest("hex").slice(0, 24);
}
export function adminOk(req) {
  const want = process.env.ADMIN_KEY || "";
  const got = req.headers.get("x-admin-key") || "";
  if (want.length < 12) return false;
  const a = createHash("sha256").update(want).digest(), b = createHash("sha256").update(got).digest();
  return timingSafeEqual(a, b);
}
export async function readAll(store, max = 200) {
  const { blobs } = await store.list();
  const keys = blobs.map(b => b.key).sort().reverse().slice(0, max);
  const recs = await Promise.all(keys.map(k => store.get(k, { type: "json" })));
  return recs.filter(Boolean);
}
