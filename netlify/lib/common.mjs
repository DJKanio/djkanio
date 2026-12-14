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
  return new Response(JSON.stringify(body, null, 1), { status, headers: { "Content-Type": "application/json; charset=utf-8", "X-Content-Type-Options": "nosniff", ...CORS, ...extra } });
}

// field limits (characters)
export const MAX = { name: 40, from: 60, can: 120, message: 400 };
export const PROMPTS = ["song", "letter", "memory", "toai", "free"];
const LINK = /(https?:|ftp:|www\.|\b[a-z0-9-]+\.(com|net|org|io|ai|app|dev|jp|co|xyz|ru|cn|me|ly|gg|info|biz|link|site|top)\b|[\w.+-]+@[\w-]+\.)/i;
const TAGS = /[<>{}\[\]`\\]/;
// personal details children might type: phone numbers, postcodes, street addresses, named schools
const PII = [
  /\d{2,4}[-－ー‐ ]?\d{2,4}[-－ー‐ ]?\d{3,4}/,
  /\d{9,}/,
  /〒|\d{3}[-－ー‐]\d{4}/,
  /丁目|番地|\d+\s*番\s*\d+\s*号|マンション\s*\d|号室/,
  /[一-龥ぁ-んァ-ヶA-Za-z]{1,12}(小学校|中学校|高等学校|高校|幼稚園|保育園)/,
];
export function looksPersonal(v) { return PII.some(r => r.test(v)); }

// returns { ok, rec } or { ok:false, error, code }
export function cleanVisit(input) {
  if (!input || typeof input !== "object") return { ok: false, code: "json", error: "Send a JSON object." };
  const human = input.kind === "human";
  const max = human ? { name: 16, message: 400 } : MAX;
  const out = { kind: human ? "human" : "ai" };
  for (const k of Object.keys(max)) {
    let v = input[k] == null ? "" : String(input[k]);
    v = v.normalize("NFKC").replace(/\r\n?/g, "\n");
    v = k === "message" ? v.replace(/[^\S\n]+/g, " ").replace(/\n{3,}/g, "\n\n") : v.replace(/\s+/g, " ");
    v = v.replace(/[\u0000-\u0009\u000B-\u001F\u007F\u200B-\u200F\u202A-\u202E\u2066-\u2069]/g, "").trim();
    if (v.length > max[k]) return { ok: false, code: "long", field: k, error: `"${k}" is too long (max ${max[k]} characters).` };
    if (LINK.test(v)) return { ok: false, code: "link", field: k, error: `No links, domains or e-mail addresses, please ("${k}").` };
    if (TAGS.test(v)) return { ok: false, code: "tags", field: k, error: `Plain words only: no < > { } [ ] \` or \\ ("${k}").` };
    if (looksPersonal(v)) return { ok: false, code: "pii", field: k, error: `Please leave out phone numbers, addresses and school names ("${k}").` };
    out[k] = v;
  }
  if (!out.name) return { ok: false, code: "name", error: '"name" is required.' };
  if (!out.message) return { ok: false, code: "message", error: '"message" is required.' };
  if (human) out.prompt = PROMPTS.includes(input.prompt) ? input.prompt : "free";
  const rt = String(input.replyTo || "");
  if (rt && /^[0-9]{14}-[a-z0-9]{1,8}$/.test(rt)) out.replyTo = rt;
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
