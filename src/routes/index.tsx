import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Vault — save links & notes" },
      {
        name: "description",
        content:
          "A minimalist personal read-later and important-facts vault. One input, one feed. Search, pin, and tag.",
      },
      { property: "og:title", content: "Vault — save links & notes" },
      {
        property: "og:description",
        content: "A minimalist personal read-later and important-facts vault.",
      },
    ],
  }),
  component: Vault,
});

type Entry = {
  id: string;
  url: string | null;
  title: string;
  note: string;
  tags: string[];
  isPinned: boolean;
  isActioned: boolean;
  createdAt: string;
  body?: string | null;
};

const DEFAULT_API = (import.meta as any).env?.VITE_API_URL || "http://localhost:3001";

function getApiBase() {
  if (typeof window === "undefined") return DEFAULT_API;
  return window.localStorage.getItem("vaultApiUrl") || DEFAULT_API;
}

function timeAgo(iso: string) {
  const d = new Date(iso).getTime();
  const s = Math.floor((Date.now() - d) / 1000);
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h`;
  const days = Math.floor(h / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString();
}

function useDarkMode() {
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const saved = localStorage.getItem("vaultDark");
    const prefers =
      saved === null
        ? window.matchMedia("(prefers-color-scheme: dark)").matches
        : saved === "1";
    setDark(prefers);
  }, []);
  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
    localStorage.setItem("vaultDark", dark ? "1" : "0");
  }, [dark]);
  return [dark, setDark] as const;
}

function Vault() {
  const [entries, setEntries] = useState<Entry[]>([]);
  const [search, setSearch] = useState("");
  const [activeTag, setActiveTag] = useState<string | null>(null);
  const [content, setContent] = useState("");
  const [note, setNote] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [showExtras, setShowExtras] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [apiBase, setApiBase] = useState(DEFAULT_API);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [dark, setDark] = useDarkMode();
  const inputRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setApiBase(getApiBase());
  }, []);

  async function load(term = "") {
    try {
      setError(null);
      const url = new URL(`${apiBase}/entries`);
      if (term) url.searchParams.set("search", term);
      const res = await fetch(url.toString());
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data: Entry[] = await res.json();
      setEntries(data);
    } catch (err: any) {
      setError(
        `Can't reach server at ${apiBase}. Start it with \`cd server && npm install && npm start\`.`,
      );
    }
  }

  useEffect(() => {
    if (!apiBase) return;
    load(search);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [apiBase]);

  // debounce search
  useEffect(() => {
    const t = setTimeout(() => load(search), 200);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search]);

  async function addEntry(e?: React.FormEvent) {
    e?.preventDefault();
    if (!content.trim()) return;
    setLoading(true);
    try {
      const res = await fetch(`${apiBase}/entries`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          content: content.trim(),
          note: note.trim(),
          tags: tagsInput,
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setContent("");
      setNote("");
      setTagsInput("");
      setShowExtras(false);
      inputRef.current?.focus();
      await load(search);
    } catch (err: any) {
      setError(err.message || "Failed to save");
    } finally {
      setLoading(false);
    }
  }

  async function patchEntry(id: string, patch: Partial<Entry>) {
    // optimistic
    setEntries((cur) =>
      cur.map((e) => (e.id === id ? { ...e, ...patch } : e)),
    );
    try {
      await fetch(`${apiBase}/entries/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      await load(search);
    } catch {
      /* ignore */
    }
  }

  async function deleteEntry(id: string) {
    if (!confirm("Delete this entry?")) return;
    setEntries((cur) => cur.filter((e) => e.id !== id));
    try {
      await fetch(`${apiBase}/entries/${id}`, { method: "DELETE" });
    } catch {
      /* ignore */
    }
  }

  const filtered = useMemo(() => {
    if (!activeTag) return entries;
    return entries.filter((e) => e.tags?.includes(activeTag));
  }, [entries, activeTag]);

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      addEntry();
    }
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-border bg-background/85 backdrop-blur">
        <div className="mx-auto flex max-w-2xl items-center gap-2 px-4 py-3">
          <div className="flex items-center gap-2 font-semibold tracking-tight">
            <span className="inline-block h-2.5 w-2.5 rounded-full bg-primary" />
            Vault
          </div>
          <div className="ml-2 flex-1">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search title, note, tags…"
              className="w-full rounded-full border border-input bg-background px-4 py-1.5 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring/30"
            />
          </div>
          <button
            onClick={() => setDark(!dark)}
            title="Toggle theme"
            className="rounded-full p-2 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            aria-label="Toggle dark mode"
          >
            {dark ? "☀" : "☾"}
          </button>
          <button
            onClick={() => setSettingsOpen((s) => !s)}
            title="Settings"
            className="rounded-full p-2 text-muted-foreground hover:bg-accent hover:text-accent-foreground"
            aria-label="Settings"
          >
            ⚙
          </button>
        </div>
        {activeTag && (
          <div className="mx-auto flex max-w-2xl items-center gap-2 px-4 pb-2 text-xs text-muted-foreground">
            <span>Filtered by tag:</span>
            <button
              onClick={() => setActiveTag(null)}
              className="rounded-full bg-accent px-2 py-0.5 text-accent-foreground hover:bg-accent/70"
            >
              #{activeTag} ✕
            </button>
          </div>
        )}
        {settingsOpen && (
          <div className="mx-auto max-w-2xl border-t border-border px-4 py-3 text-sm">
            <label className="mb-1 block text-xs text-muted-foreground">
              API server URL
            </label>
            <div className="flex gap-2">
              <input
                value={apiBase}
                onChange={(e) => setApiBase(e.target.value)}
                className="flex-1 rounded-md border border-input bg-background px-2 py-1 text-sm outline-none focus:border-ring"
              />
              <button
                onClick={() => {
                  localStorage.setItem("vaultApiUrl", apiBase);
                  setSettingsOpen(false);
                  load(search);
                }}
                className="rounded-md bg-primary px-3 py-1 text-sm text-primary-foreground hover:bg-primary/90"
              >
                Save
              </button>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              Defaults to <code>{DEFAULT_API}</code>. Run the server with{" "}
              <code>cd server &amp;&amp; npm install &amp;&amp; npm start</code>.
            </p>
          </div>
        )}
      </header>

      {/* Feed */}
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pb-40 pt-4">
        {error && (
          <div className="mb-3 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {error}
          </div>
        )}
        {filtered.length === 0 && !error && (
          <div className="mt-16 text-center text-sm text-muted-foreground">
            Nothing here yet. Paste a link or a note below and hit Enter.
          </div>
        )}
        <ul className="flex flex-col gap-2">
          {filtered.map((e) => (
            <li
              key={e.id}
              className={[
                "group rounded-lg border border-border bg-card px-3 py-2.5 text-card-foreground shadow-sm transition",
                e.isActioned ? "opacity-55" : "",
                e.isPinned ? "border-primary/40" : "",
              ].join(" ")}
            >
              <div className="flex items-start gap-2">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    {e.isPinned && (
                      <span title="Pinned" className="text-xs text-primary">
                        📌
                      </span>
                    )}
                    {e.url ? (
                      <a
                        href={e.url}
                        target="_blank"
                        rel="noreferrer noopener"
                        className={`truncate text-sm font-medium hover:underline ${
                          e.isActioned ? "line-through" : ""
                        }`}
                        title={e.url}
                      >
                        {e.title}
                      </a>
                    ) : (
                      <span
                        className={`truncate text-sm font-medium ${
                          e.isActioned ? "line-through" : ""
                        }`}
                      >
                        {e.title}
                      </span>
                    )}
                  </div>
                  {e.url && (
                    <div className="mt-0.5 truncate text-xs text-muted-foreground">
                      {safeHost(e.url)}
                    </div>
                  )}
                  {e.body && !e.url && e.body !== e.title && (
                    <div className="mt-1 whitespace-pre-wrap break-words text-sm text-foreground/90">
                      {e.body}
                    </div>
                  )}
                  {e.note && (
                    <div className="mt-1 text-sm text-muted-foreground">
                      {e.note}
                    </div>
                  )}
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    {e.tags?.map((t) => (
                      <button
                        key={t}
                        onClick={() => setActiveTag(t)}
                        className="rounded-full bg-accent px-2 py-0.5 text-accent-foreground hover:bg-accent/70"
                      >
                        #{t}
                      </button>
                    ))}
                    <span className="ml-auto">{timeAgo(e.createdAt)}</span>
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-center gap-1 opacity-70 transition group-hover:opacity-100">
                  <IconBtn
                    title={e.isPinned ? "Unpin" : "Pin"}
                    onClick={() => patchEntry(e.id, { isPinned: !e.isPinned })}
                  >
                    {e.isPinned ? "📌" : "📍"}
                  </IconBtn>
                  <IconBtn
                    title={e.isActioned ? "Mark unread" : "Mark done"}
                    onClick={() =>
                      patchEntry(e.id, { isActioned: !e.isActioned })
                    }
                  >
                    {e.isActioned ? "↺" : "✓"}
                  </IconBtn>
                  <IconBtn title="Delete" onClick={() => deleteEntry(e.id)}>
                    ✕
                  </IconBtn>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </main>

      {/* Composer */}
      <form
        onSubmit={addEntry}
        className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background/95 backdrop-blur"
      >
        <div className="mx-auto max-w-2xl px-4 py-3">
          {showExtras && (
            <div className="mb-2 flex flex-col gap-2 sm:flex-row">
              <input
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Optional note — why are you saving this?"
                className="flex-1 rounded-md border border-input bg-background px-3 py-1.5 text-sm outline-none focus:border-ring"
              />
              <input
                value={tagsInput}
                onChange={(e) => setTagsInput(e.target.value)}
                placeholder="tags, comma, separated"
                className="w-full rounded-md border border-input bg-background px-3 py-1.5 text-sm outline-none focus:border-ring sm:w-56"
              />
            </div>
          )}
          <div className="flex items-end gap-2">
            <button
              type="button"
              onClick={() => setShowExtras((s) => !s)}
              className="rounded-full border border-input bg-background px-2.5 py-2 text-sm text-muted-foreground hover:bg-accent hover:text-accent-foreground"
              title="Add note & tags"
            >
              +
            </button>
            <textarea
              ref={inputRef}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              onKeyDown={onKeyDown}
              rows={1}
              placeholder="Paste a link or type a note — Enter to save"
              className="max-h-40 min-h-[40px] flex-1 resize-none rounded-2xl border border-input bg-background px-4 py-2 text-sm outline-none focus:border-ring focus:ring-2 focus:ring-ring/30"
            />
            <button
              type="submit"
              disabled={loading || !content.trim()}
              className="rounded-full bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition hover:bg-primary/90 disabled:opacity-50"
            >
              {loading ? "…" : "Save"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}

function IconBtn({
  children,
  onClick,
  title,
}: {
  children: React.ReactNode;
  onClick: () => void;
  title: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      className="rounded-md px-1.5 py-0.5 text-xs text-muted-foreground hover:bg-accent hover:text-accent-foreground"
    >
      {children}
    </button>
  );
}

function safeHost(u: string) {
  try {
    return new URL(u).host.replace(/^www\./, "");
  } catch {
    return u;
  }
}
