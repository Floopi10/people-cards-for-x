// Finding handles in text and reading a public profile page. No Obsidian here, so it can be tested alone.

const HANDLE = /(?<![\w@./\\])@([A-Za-z0-9_]{2,15})(?![\w@/]|\.\w|-\w)|https?:\/\/(?:www\.)?(?:x|twitter)\.com\/(\w{2,15})(?=[/?\s)\]>"']|$)/g;
const NOT_PEOPLE = new Set("i home search explore settings intent share hashtag notifications messages compose login signup tos privacy media param return returns author deprecated import type types override everyone here channel all".split(" "));
const OTHER_APP = /(telegram|телеграм\w*|\btg|(?:^|[^а-яё])тг|t\.me|discord|instagram|insta|tiktok|youtube|github)\s*[:\-–(]?\s*$/i;

export interface Found { handle: string; start: number; end: number }

// Handles in one line. `@name` right after "Telegram:" and the like belongs to another app, so it is skipped.
export function findHandles(line: string): Found[] {
  const out: Found[] = [];
  for (const m of line.matchAll(HANDLE)) {
    const handle = m[1] ?? m[2], start = m.index ?? 0;
    if (NOT_PEOPLE.has(handle.toLowerCase()) || /^\d+$/.test(handle)) continue;
    if (m[1] && OTHER_APP.test(line.slice(Math.max(0, start - 24), start))) continue;
    out.push({ handle, start, end: start + m[0].length });
  }
  return out;
}

export interface Mention { path: string; line: number; text: string }
// Every mention in a note, code blocks aside. One entry per person per line.
export function scan(path: string, text: string): Map<string, Mention[]> {
  const out = new Map<string, Mention[]>();
  let fence = "";
  text.split("\n").forEach((raw, line) => {
    const f = raw.match(/^\s*(`{3,}|~{3,})/)?.[1];
    if (f) {
      if (!fence) fence = f;
      else if (f[0] === fence[0] && f.length >= fence.length) fence = "";
      return;
    }
    if (fence) return;
    const s = raw.replace(/`[^`]*`/g, (c) => " ".repeat(c.length));
    for (const key of new Set(findHandles(s).map((h) => h.handle.toLowerCase()))) {
      const l = out.get(key) ?? [];
      l.push({ path, line, text: raw.trim().slice(0, 400) });
      out.set(key, l);
    }
  });
  return out;
}

// One row per note, in the order given, with the first line that mentions the person.
export function byNote(all: Mention[]): (Mention & { times: number })[] {
  const out = new Map<string, Mention & { times: number }>();
  for (const m of all) { const o = out.get(m.path); if (o) o.times++; else out.set(m.path, { ...m, times: 1 }); }
  return [...out.values()];
}

export type Badge = "person" | "company" | "government" | "";
export interface Profile { handle: string; name: string; badge: Badge; bio: string; avatar: string; followers: string; post?: { id: string; text: string; at: number }; at: number }

export const timeOf = (id: string) => Number((BigInt(id) >> 22n) + 1288834974657n); // the id itself holds the time

// Reads the page X shows to visitors. It leans on the few things that are hard to change:
// the only h1, the avatar's alt text, the followers link and status links.
export function readProfile(doc: Document, handle: string, now = Date.now()): Profile | null {
  const h1 = doc.querySelector("main h1"), me = handle.toLowerCase();
  if (!h1) return null;
  let bio = "", up: Element | null = h1;
  for (let i = 0; up && i < 6 && !bio; i++, up = up.parentElement) {
    const next = up.nextElementSibling;
    if (next?.getAttribute("dir") === "auto") bio = (next.textContent ?? "").trim();
  }
  // The checkmark sits next to the name. Its icon is named after the kind of account.
  const mark = h1.parentElement?.querySelector("svg use")?.getAttribute("href") ?? "";
  const badge: Badge = /verified-business/.test(mark) ? "company" : /verified-government/.test(mark) ? "government" : /verified/.test(mark) ? "person" : "";
  const img = Array.from(doc.querySelectorAll("main img[alt]")).find((i) => i.getAttribute("alt")?.toLowerCase() === `@${me}`)?.getAttribute("src") ?? "";
  const link = Array.from(doc.querySelectorAll('main a[href$="followers"]')).find((a) => a.getAttribute("href")?.toLowerCase().startsWith(`/${me}/`));
  const real = link?.getAttribute("href")?.split("/")[1] || handle;
  let post: Profile["post"];
  for (const a of Array.from(doc.querySelectorAll("article"))) {
    if (a.parentElement?.closest("article")) continue;
    const mine = (s: string) => Array.from(a.querySelectorAll(s)).filter((e) => e.closest("article") === a && !e.closest('[data-slot="embedded-tweet-frame"]'));
    const m = mine('a[href*="/status/"]').map((l) => (l.getAttribute("href") ?? "").match(/\/(\w+)\/status\/(\d+)$/)).find((x) => x);
    if (!m || m[1].toLowerCase() !== me) continue; // a repost
    if (post && timeOf(m[2]) <= post.at) continue; // the pinned post comes first but is rarely the latest
    const body = mine('[data-testid="tweetText"], div[lang]')[0]?.cloneNode(true) as Element | undefined;
    body?.querySelectorAll("button").forEach((b) => b.remove());
    post = { id: m[2], text: (body?.textContent ?? "").trim(), at: timeOf(m[2]) };
  }
  return {
    handle: real, name: h1.textContent?.trim() || handle, badge, bio,
    avatar: /^https:\/\/pbs\.twimg\.com\//.test(img) ? img.replace("_400x400", "_x96") : "",
    followers: (link?.textContent ?? "").replace(/followers?/i, "").trim(), post, at: now,
  };
}

export const ago = (ms: number, now = Date.now()) => {
  const m = Math.max(0, Math.round((now - ms) / 6e4));
  return m < 1 ? "just now" : m < 60 ? `${m}m ago` : m < 1440 ? `${Math.round(m / 60)}h ago` : `${Math.round(m / 1440)}d ago`;
};
export const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
// Whole calendar days since a YYYY-MM-DD date.
export function daysSince(date: string, now = new Date()): number | null {
  const m = /^(\d{4})-(\d\d)-(\d\d)/.exec(date);
  return m ? Math.round((+new Date(now.getFullYear(), now.getMonth(), now.getDate()) - +new Date(+m[1], +m[2] - 1, +m[3])) / 864e5) : null;
}
export const talkedText = (date: string | undefined, now = new Date()) => {
  const n = date ? daysSince(date, now) : null;
  return n === null ? "" : n <= 0 ? "Talked today" : n === 1 ? "Talked yesterday" : `Talked ${n} days ago`;
};
export const brief = (s: string, n: number) => {
  const t = s.replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t;
};
// The part of a line around the handle, so a long paragraph still shows why the person is in it.
export function around(line: string, handle: string, n: number) {
  const s = line.replace(/^[#>\-*|\s]+/, "").replace(/\s+/g, " ").trim(), i = s.toLowerCase().indexOf(handle.toLowerCase());
  if (s.length <= n || i < n * 0.6) return brief(s, n);
  const from = s.indexOf(" ", Math.max(0, i - Math.round(n * 0.4))) + 1;
  return "…" + brief(s.slice(from), n - 1);
}
