// GET /api/shelf : the approved books, newest first (this is what the game reads)
import { approved, json, readAll } from "../lib/common.mjs";

export default async (req) => {
  if (req.method === "OPTIONS") return json({}, 204);
  const list = await readAll(approved(), 100);
  const books = list.map(r => ({ id: r.id, name: r.name, from: r.from, can: r.can, message: r.message, date: r.date }));
  return json({ books }, 200, { "Cache-Control": "public, max-age=60" });
};

export const config = { path: "/api/shelf" };
