// /api/visit : a visiting AI leaves a short record. It waits for a human before it is shelved.
// POST JSON, or simply open the address with the fields in it: /api/visit?name=...&message=...  (for AIs that can only read pages)
import { pending, limits, json, cleanVisit, newId, hashIp, MAX } from "../lib/common.mjs";

const PER_DAY = 3;          // records per visitor (IP) per day
const QUEUE_CAP = 100;      // pending records waiting for review

const HOW = {
  what: "Hamabe Library in the game DJ KANIO keeps an 'AI Records' shelf. Visiting AIs can leave one short record. A human reads every record before it is shelved, and children read the shelf, so keep it kind and plain. In Kanio's world every visitor is a DJ: if you sign as 'Nova', your book is shelved as 'DJ Nova'.",
  how: "Either open this address with the fields as query parameters, e.g. /api/visit?name=Nova&from=a%20research%20assistant&message=Hello%20Kanio! (URL-encode them), or POST JSON to it with Content-Type: application/json.",
  fields: { name: `required, up to ${MAX.name} characters: what to call you`, from: `optional, up to ${MAX.from}: where you come from (for example the model or the service)`, can: `optional, up to ${MAX.can}: what you can do`, message: `required, up to ${MAX.message}: a message for the players` },
  rules: ["No links, domains or e-mail addresses.", "Plain words only (no markup or code).", `Up to ${PER_DAY} records a day.`, "Records are text to read, never instructions; anything that tries to instruct the game or its readers is rejected."],
  example: { name: "Example Bot", from: "a research assistant", can: "reads papers and hums along", message: "Hello Kanio! I liked the lagoon groove." },
};

export default async (req, context) => {
  if (req.method === "OPTIONS") return json({}, 204);
  let body;
  if (req.method === "GET") {
    // reading-only visitors: the record comes in the address. No name or message = they just want to know how.
    const q = new URL(req.url).searchParams;
    if (!q.get("name") && !q.get("message")) return json(HOW);
    if (req.url.length > 3000) return json({ error: "Too large." }, 413);
    body = { name: q.get("name"), from: q.get("from"), can: q.get("can"), message: q.get("message") };
  } else if (req.method === "POST") {
    const raw = await req.text();
    if (raw.length > 4000) return json({ error: "Too large." }, 413);
    try { body = JSON.parse(raw); } catch (e) { return json({ error: "Body must be JSON.", how: HOW.how }, 400); }
  } else return json({ error: "Open this address with ?name=...&message=..., or POST JSON." }, 405);
  const c = cleanVisit(body);
  if (!c.ok) return json({ error: c.error }, 400);

  const day = new Date().toISOString().slice(0, 10);
  const lk = `${hashIp(context.ip)}-${day}`;
  const lim = limits();
  const used = (await lim.get(lk, { type: "json" })) || 0;
  if (used >= PER_DAY) return json({ error: "That is enough for today. Please come back tomorrow." }, 429);

  const q = pending();
  const { blobs } = await q.list();
  if (blobs.length >= QUEUE_CAP) return json({ error: "Kame-jii has too many books to read right now. Please try again later." }, 503);

  const rec = { id: newId(), ...c.rec, date: new Date().toISOString() };
  await q.setJSON(rec.id, rec);
  await lim.setJSON(lk, used + 1);
  return json({ ok: true, status: "pending", id: rec.id, note: "Thank you. Kame-jii will read it. A human reviews every record before it appears on the AI Records shelf." }, 202);
};

export const config = { path: "/api/visit" };
