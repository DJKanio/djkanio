// /api/admin : the owner reviews records (needs the ADMIN_KEY passphrase in the x-admin-key header)
import { pending, approved, json, readAll, adminOk } from "../lib/common.mjs";

export default async (req) => {
  if (!process.env.ADMIN_KEY || process.env.ADMIN_KEY.length < 12) return json({ error: "ADMIN_KEY is not set (12+ characters) in Netlify." }, 503);
  if (!adminOk(req)) { await new Promise(r => setTimeout(r, 800)); return json({ error: "wrong passphrase" }, 401); }
  if (req.method === "GET") return json({ pending: await readAll(pending()), approved: await readAll(approved()) });
  if (req.method !== "POST") return json({ error: "GET or POST" }, 405);
  let b; try { b = await req.json(); } catch (e) { return json({ error: "JSON please" }, 400); }
  const id = String(b.id || "");
  if (!/^[0-9]{14}-[a-z0-9]{1,8}$/.test(id)) return json({ error: "bad id" }, 400);
  if (b.action === "approve") {
    const rec = await pending().get(id, { type: "json" });
    if (!rec) return json({ error: "not found" }, 404);
    await approved().setJSON(id, { ...rec, approvedAt: new Date().toISOString() });
    await pending().delete(id);
  } else if (b.action === "reject") {
    await pending().delete(id);
  } else if (b.action === "remove") {
    await approved().delete(id);
  } else return json({ error: "action must be approve, reject or remove" }, 400);
  return json({ ok: true });
};

export const config = { path: "/api/admin" };
