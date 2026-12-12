import { test } from "node:test";
import assert from "node:assert/strict";
import { parseHTML } from "linkedom";
import { ago, around, byNote, daysSince, findHandles, readProfile, scan, talkedText, timeOf } from "../src/handles.ts";

const H = (s: string) => findHandles(s).map((h) => h.handle);

test("finds people, not emails, packages or other apps", () => {
  assert.deepEqual(H("met @ann_1 and (@Bob), then @carl."), ["ann_1", "Bob", "carl"]);
  assert.deepEqual(H("mail a@site.com, npm i @types/node, @my-pkg, x@@y, @waytoolonghandle123"), []);
  assert.deepEqual(H("Telegram: @ann, tg @bob, тг: @eve, t.me/@carl, but X @dan"), ["dan"]);
  assert.deepEqual(H("see https://x.com/ann?s=20 and https://twitter.com/Bob/status/12 and https://x.com/home"), ["ann", "Bob"]);
  assert.deepEqual(findHandles("hi @ann!")[0], { handle: "ann", start: 3, end: 7 });
});

test("scans a note line by line and skips code", () => {
  const m = scan("a.md", "@ann said hi to @ann\n```\n@Component\n```\nuse `@inline` here\n- call @Bob");
  assert.deepEqual([...m.keys()], ["ann", "bob"]);
  assert.deepEqual(m.get("ann")!.map((x) => x.line), [0]);
  assert.equal(m.get("bob")![0].line, 5);
  const x = { text: "", line: 0 };
  assert.deepEqual(byNote([{ ...x, path: "b" }, { ...x, path: "a" }, { ...x, path: "b", line: 9 }]).map((n) => [n.path, n.line, n.times]), [["b", 0, 2], ["a", 0, 1]]);
});

const id = (n: number) => String(2131000000000000000n + BigInt(n) * 1000000000n);
const art = (h: string, n: number, t: string) => `<article><a href="/${h}/status/${id(n)}">1h</a><div lang="en"><span>${t}</span><button>Show more</button></div></article>`;
const page = (html: string) => parseHTML(`<html><body>${html}</body></html>`).document as unknown as Document;

test("reads a public profile and picks the latest own post, not the pinned one or a repost", () => {
  const p = readProfile(page(`<main><div><div><img alt="@Ann" src="https://pbs.twimg.com/profile_images/1/a_400x400.jpg"></div><div><span><h1 dir="auto">Ann Lee</h1><div><span aria-label="Verified account"><svg><use href="#icon-verified-business-color"></use></svg></span></div></span><span><span dir="ltr">@Ann</span></span></div></div><div dir="auto"><span>Builds things. </span><a href="/acme">@acme</a></div><a href="/Ann/following"><span>5</span> Following</a><a href="/Ann/verified_followers"><div><span>19.2K</span> <span>Followers</span></div></a>${art("Ann", 1, "pinned")}${art("zed", 9, "shared")}${art("Ann", 5, "latest")}</main>`), "ann", 7)!;
  assert.deepEqual([p.handle, p.name, p.bio, p.followers, p.at], ["Ann", "Ann Lee", "Builds things. @acme", "19.2K", 7]);
  assert.ok(p.avatar.endsWith("a_x96.jpg"));
  const badge = (icon: string) => readProfile(page(`<main><span><h1>Ann</h1>${icon && `<svg><use href="#icon-verified-${icon}-color"></use></svg>`}</span><article><svg><use href="#icon-verified-premium-color"></use></svg></article></main>`), "ann")!.badge;
  assert.deepEqual([p.badge, badge("premium"), badge("government"), badge("")], ["company", "person", "government", ""]);
  assert.deepEqual(p.post, { id: id(5), text: "latest", at: timeOf(id(5)) });
  assert.equal(readProfile(page("<p>nothing</p>"), "ann"), null);
});

test("a long line is cut around the person", () => {
  const s = around("- " + "word ".repeat(60) + "ask @ann about it " + "tail ".repeat(40), "ann", 80);
  assert.ok(s.startsWith("…") && s.includes("@ann about") && s.length <= 81);
  assert.equal(around("> hi @ann", "ann", 80), "hi @ann");
});

test("dates", () => {
  const now = new Date(2026, 11, 12, 23, 50);
  assert.equal(daysSince("2026-12-01", now), 11);
  assert.deepEqual(["2026-12-12", "2026-12-11", "2026-12-01", "", "soon"].map((d) => talkedText(d, now)), ["Talked today", "Talked yesterday", "Talked 11 days ago", "", ""]);
  assert.equal(ago(0, 3 * 36e5), "3h ago");
});
