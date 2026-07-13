// Personal Bookmark & Note Vault — self-hosted Express server.
// Storage: flat JSON file (entries.json) via fs. No DB.
//
// Run:
//   cd server && npm install && npm start
// Default port: 3001. Override with PORT env var.

import express from "express";
import cors from "cors";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import crypto from "node:crypto";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE = path.join(__dirname, "entries.json");

const app = express();
app.use(cors());
app.use(express.json({ limit: "1mb" }));

async function readAll() {
  try {
    const raw = await fs.readFile(DATA_FILE, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    if (err.code === "ENOENT") return [];
    throw err;
  }
}

async function writeAll(entries) {
  await fs.writeFile(DATA_FILE, JSON.stringify(entries, null, 2), "utf8");
}

const URL_RE = /^https?:\/\/\S+$/i;

function isUrl(s) {
  return typeof s === "string" && URL_RE.test(s.trim());
}

async function fetchTitle(url) {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 6000);
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { "User-Agent": "VaultBot/1.0" },
      redirect: "follow",
    });
    clearTimeout(t);
    const html = await res.text();
    const m =
      html.match(/<meta[^>]+property=["']og:title["'][^>]+content=["']([^"']+)["']/i) ||
      html.match(/<title[^>]*>([^<]+)<\/title>/i);
    if (m && m[1]) return m[1].trim().slice(0, 300);
  } catch {
    /* ignore */
  }
  return url;
}

function normalizeTags(tags) {
  if (!tags) return [];
  if (Array.isArray(tags)) return tags.map((t) => String(t).trim()).filter(Boolean);
  return String(tags)
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);
}

// GET /entries?search=
app.get("/entries", async (req, res) => {
  try {
    const entries = await readAll();
    const search = (req.query.search || "").toString().trim().toLowerCase();
    let out = entries;
    if (search) {
      out = entries.filter((e) => {
        const hay = [
          e.title || "",
          e.note || "",
          (e.tags || []).join(" "),
        ]
          .join(" ")
          .toLowerCase();
        return hay.includes(search);
      });
    }
    out = [...out].sort((a, b) => {
      if (!!b.isPinned - !!a.isPinned !== 0) return !!b.isPinned - !!a.isPinned;
      return new Date(b.createdAt) - new Date(a.createdAt);
    });
    res.json(out);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /entries { content, note?, tags? }
app.post("/entries", async (req, res) => {
  try {
    const { content, note, tags } = req.body || {};
    if (!content || !String(content).trim()) {
      return res.status(400).json({ error: "content is required" });
    }
    const raw = String(content).trim();
    const asUrl = isUrl(raw);
    let title;
    let url = null;
    if (asUrl) {
      url = raw;
      title = await fetchTitle(raw);
    } else {
      title = raw.split(/\r?\n/)[0].slice(0, 300);
    }
    const entry = {
      id: crypto.randomUUID(),
      url,
      title,
      note: note ? String(note).trim() : "",
      tags: normalizeTags(tags),
      isPinned: false,
      isActioned: false,
      createdAt: new Date().toISOString(),
      // keep original text body when non-url for reference
      body: asUrl ? null : raw,
    };
    const entries = await readAll();
    entries.push(entry);
    await writeAll(entries);
    res.status(201).json(entry);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PATCH /entries/:id — toggle/update isPinned, isActioned, note, tags
app.patch("/entries/:id", async (req, res) => {
  try {
    const entries = await readAll();
    const idx = entries.findIndex((e) => e.id === req.params.id);
    if (idx === -1) return res.status(404).json({ error: "not found" });
    const patch = req.body || {};
    const cur = entries[idx];
    if (typeof patch.isPinned === "boolean") cur.isPinned = patch.isPinned;
    if (typeof patch.isActioned === "boolean") cur.isActioned = patch.isActioned;
    if (typeof patch.note === "string") cur.note = patch.note;
    if (patch.tags !== undefined) cur.tags = normalizeTags(patch.tags);
    entries[idx] = cur;
    await writeAll(entries);
    res.json(cur);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// DELETE /entries/:id
app.delete("/entries/:id", async (req, res) => {
  try {
    const entries = await readAll();
    const next = entries.filter((e) => e.id !== req.params.id);
    if (next.length === entries.length)
      return res.status(404).json({ error: "not found" });
    await writeAll(next);
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get("/health", (_req, res) => res.json({ ok: true }));

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => {
  console.log(`Vault server listening on http://localhost:${PORT}`);
  console.log(`Data file: ${DATA_FILE}`);
});
