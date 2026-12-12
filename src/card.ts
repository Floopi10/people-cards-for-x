import { setIcon } from "obsidian";
import type PeopleCards from "./main";
import type { Look } from "./main";
import { ago, around, brief, byNote, talkedText, today } from "./handles";

const BADGE = { person: "Verified account", company: "Verified organization", government: "Government account" };

// The popover. It stays while the mouse is over the handle or the card, or while you type in it.
export class Card {
  private el: HTMLElement;
  private x!: HTMLElement; // the part that comes from X
  private opening: number;
  private closing = 0;
  private off: () => void;

  constructor(private p: PeopleCards, private h: string, private anchor: HTMLElement, delay: number) {
    const doc = anchor.ownerDocument;
    this.el = createDiv({ cls: "pc-card", attr: { role: "dialog", "aria-label": `@${h}` } });
    const stay = () => window.clearTimeout(this.closing);
    const leave = () => { stay(); this.closing = window.setTimeout(() => { if (!this.typing()) this.destroy(); }, 280); };
    const down = (e: MouseEvent) => { const n = e.target as Node; if (!this.el.contains(n) && !anchor.contains(n)) this.destroy(); };
    anchor.addEventListener("mouseleave", leave);
    anchor.addEventListener("mouseenter", stay);
    this.el.addEventListener("mouseleave", leave);
    this.el.addEventListener("mouseenter", stay);
    doc.addEventListener("mousedown", down, true);
    this.off = () => {
      anchor.removeEventListener("mouseleave", leave);
      anchor.removeEventListener("mouseenter", stay);
      doc.removeEventListener("mousedown", down, true);
    };
    this.opening = window.setTimeout(() => this.open(), delay);
  }
  isFor(h: string, a: HTMLElement) { return this.anchor === a && this.h === h; }
  private typing() { return this.el.ownerDocument.activeElement instanceof HTMLInputElement && this.el.contains(this.el.ownerDocument.activeElement); }
  destroy() {
    window.clearTimeout(this.opening);
    window.clearTimeout(this.closing);
    this.off();
    this.el.querySelector("input")?.blur(); // saves an unfinished note
    this.el.remove();
    this.p.closed(this);
  }

  private open() {
    if (!this.anchor.isConnected) return this.destroy();
    this.x = this.el.createDiv({ cls: "pc-x" });
    this.mine();
    this.notes();
    this.anchor.ownerDocument.body.appendChild(this.el);
    const known = this.p.data.profiles[this.h.toLowerCase()];
    if (known) this.profile({ profile: known });
    else this.profile({ error: "Looking them up on X…" });
    this.place();
    void this.p.look(this.h).then((r) => { if (this.el.isConnected) { this.profile(r); this.place(); } });
  }
  private place() {
    const w = this.anchor.ownerDocument.defaultView ?? window, a = this.anchor.getBoundingClientRect(), c = this.el.getBoundingClientRect();
    const fitsBelow = a.bottom + 6 + c.height <= w.innerHeight - 8, fitsAbove = a.top - 6 - c.height >= 8;
    const top = fitsBelow ? a.bottom + 6 : fitsAbove ? a.top - 6 - c.height : w.innerHeight - 8 - c.height;
    this.el.style.left = `${Math.max(8, Math.min(a.left, w.innerWidth - c.width - 8))}px`;
    this.el.style.top = `${Math.max(8, top)}px`;
  }

  private profile({ profile: p, error }: Look) {
    const x = this.x;
    x.empty();
    if (!p) {
      x.createDiv({ cls: "pc-name", text: `@${this.h}` });
      x.createDiv({ cls: "pc-dim", text: error ?? "" });
      return;
    }
    const top = x.createDiv({ cls: "pc-top" });
    if (p.avatar) top.createEl("img", { cls: "pc-face", attr: { src: p.avatar, alt: "", referrerpolicy: "no-referrer" } });
    const who = top.createDiv({ cls: "pc-who" });
    const name = who.createDiv({ cls: "pc-name", text: p.name });
    if (p.badge) setIcon(name.createSpan({ cls: `pc-badge is-${p.badge}`, attr: { role: "img", "aria-label": BADGE[p.badge] } }), "badge-check");
    who.createDiv({ cls: "pc-dim", text: [`@${p.handle}`, p.followers && `${p.followers} followers`].filter(Boolean).join(" · ") });
    top.createEl("a", { cls: "pc-open", text: "Open X", href: `https://x.com/${p.handle}` });
    if (p.bio) x.createDiv({ cls: "pc-bio", text: p.bio.replace(/\n{2,}/g, "\n") });
    if (p.post) {
      const a = x.createEl("a", { cls: "pc-post", href: `https://x.com/${p.handle}/status/${p.post.id}` });
      a.createDiv({ cls: "pc-dim", text: `Last post, ${ago(p.post.at)}` });
      a.createDiv({ text: brief(p.post.text || "(no text)", 160) });
    }
    if (error) x.createDiv({ cls: "pc-dim", text: error });
  }

  private mine() {
    const me = this.p.person(this.h), box = this.el.createDiv({ cls: "pc-mine" });
    const inp = box.createEl("input", { type: "text", value: me.memo, placeholder: "What should you remember about them?", attr: { "aria-label": "Your note" } });
    inp.addEventListener("change", () => {
      const v = inp.value.trim();
      if (v === me.memo) return;
      me.memo = v;
      void this.p.setPerson(this.h, { memo: v });
    });
    inp.addEventListener("keydown", (e) => { if (e.key === "Enter") inp.blur(); });
    const row = box.createDiv({ cls: "pc-row" }), when = row.createSpan({ cls: "pc-dim", text: talkedText(me.talked) || "No talks marked yet" });
    row.createEl("button", { text: "Talked today" }).onclick = () => {
      when.setText(talkedText(today()));
      void this.p.setPerson(this.h, { talked: today() });
    };
  }

  private notes() {
    const all = byNote(this.p.mentions(this.h)), list = this.el.createDiv({ cls: "pc-notes" });
    list.createDiv({ cls: "pc-dim", text: !this.p.ready ? "Still reading your notes…" : all.length ? `In ${all.length} of your notes` : "Not in your other notes" });
    for (const m of all.slice(0, 3)) {
      const a = list.createEl("button", { cls: "pc-line" });
      a.createDiv({ cls: "pc-file", text: m.path.split("/").pop()!.replace(/\.md$/, "") + (m.times > 1 ? ` (${m.times} times)` : "") });
      a.createDiv({ cls: "pc-quote", text: around(m.text, this.h, 120) });
      a.onclick = () => void this.p.jump(m);
    }
    const foot = this.el.createDiv({ cls: "pc-foot" });
    foot.createEl("button", { text: "Open person note" }).onclick = async () => {
      const f = await this.p.personNote(this.h);
      this.destroy();
      await this.p.app.workspace.getLeaf("tab").openFile(f);
    };
    foot.createEl("button", { text: "Not an X person" }).onclick = () => void this.p.hide(this.h);
  }
}
