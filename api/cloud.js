/**
 * Cloud saves for the web and iPhone builds (the Claude artifact keeps its own
 * database). A tiny document store over a private Vercel Blob store:
 *   POST { op: "get" | "set" | "delete", path, data?, key? }
 * Paths are `cloud/<account>` and `cloud/<account>/parts/<n>`. Writing over an
 * account, or touching its parts, needs that account's key (its PIN hash).
 */
import { del, get, head, put } from "@vercel/blob";

const PATH = /^cloud\/[0-9a-f]{40}(\/parts\/[0-9]{1,3})?$/;
const MAX = 300_000;

const file = (path) => `${path}.json`;

async function read(path) {
  try {
    const r = await get(file(path), { access: "private", useCache: false });
    if (!r || !r.stream) return null;
    return JSON.parse(await new Response(r.stream).text());
  } catch (e) {
    if (e && e.name === "BlobNotFoundError") return null;
    throw e;
  }
}

const write = (path, data) =>
  put(file(path), JSON.stringify(data), {
    access: "private",
    addRandomSuffix: false,
    allowOverwrite: true,
    contentType: "application/json",
  });

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method === "GET") {
    // Health check: reads a document that never exists.
    try {
      const d = await read("cloud/" + "0".repeat(40));
      return res.status(200).json({ ok: true, exists: d !== null });
    } catch (e) {
      return res.status(500).json({ ok: false, error: String(e && e.message) });
    }
  }
  if (req.method !== "POST") return res.status(405).json({ code: "invalid_argument" });

  const body = typeof req.body === "string" ? JSON.parse(req.body || "{}") : req.body || {};
  const { op, path, data, key } = body;
  if (typeof path !== "string" || !PATH.test(path)) return res.status(400).json({ code: "invalid_argument" });
  const account = path.split("/").slice(0, 2).join("/");
  const isPart = path !== account;

  try {
    if (op === "get") {
      const d = await read(path);
      return res.status(200).json({ exists: d !== null, data: d ?? undefined });
    }
    if (op === "set") {
      if (!data || typeof data !== "object") return res.status(400).json({ code: "invalid_argument" });
      if (JSON.stringify(data).length > MAX) return res.status(413).json({ code: "quota_exceeded" });
      const acc = await read(account);
      if (isPart) {
        if (!acc || acc.hash !== key) return res.status(403).json({ code: "not_granted" });
      } else if (acc && acc.hash !== data.hash) {
        return res.status(403).json({ code: "not_granted" });
      }
      await write(path, data);
      return res.status(200).json({ ok: true });
    }
    if (op === "delete") {
      const acc = await read(account);
      if (!isPart || !acc || acc.hash !== key) return res.status(403).json({ code: "not_granted" });
      const h = await head(file(path)).catch(() => null);
      if (h) await del(h.url);
      return res.status(200).json({ ok: true });
    }
    return res.status(400).json({ code: "invalid_argument" });
  } catch (e) {
    console.error("cloud", op, e && e.message);
    return res.status(500).json({ code: "network" });
  }
}
