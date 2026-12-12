import { ItemView, setIcon, type WorkspaceLeaf } from "obsidian";
import type PeopleCards from "./main";
import { daysSince, talkedText } from "./handles";

export const VIEW = "people-cards-for-x";
const LIMIT = 200;

// Sidebar list of everyone mentioned in the vault.
export class PeopleView extends ItemView {
  private list!: HTMLElement;
  private q = "";
  private quiet = false; // people you haven't talked to for the longest time first

  constructor(l: WorkspaceLeaf, private p: PeopleCards) { super(l); }
  getViewType() { return VIEW; }
  getDisplayText() { return "People from X"; }
  getIcon() { return "contact-round"; }

  async onOpen() {
    const el = this.contentEl;
    el.empty();
    el.addClass("pc-people");
    const bar = el.createDiv({ cls: "pc-bar" }), inp = bar.createEl("input", { type: "search", placeholder: "Find a person" });
    inp.oninput = () => { this.q = inp.value.toLowerCase().replace(/^@/, ""); this.draw(); };
    const b = bar.createEl("button", { attr: { "aria-label": "Longest silence first" } });
    setIcon(b, "clock");
    b.onclick = () => { this.quiet = !this.quiet; b.toggleClass("is-active", this.quiet); this.draw(); };
    this.list = el.createDiv();
    this.draw();
  }

  draw() {
    const el = this.list;
    if (!el) return;
    el.empty();
    const names = this.p.data.profiles;
    let all = this.p.people().filter((x) => !this.q || x.key.includes(this.q) || (names[x.key]?.name ?? "").toLowerCase().includes(this.q));
    if (this.quiet) all = all.filter((x) => x.talked).sort((a, b) => (daysSince(b.talked!) ?? 0) - (daysSince(a.talked!) ?? 0));
    else all.sort((a, b) => b.count - a.count);
    if (!all.length) {
      const why = !this.p.ready ? "Reading your notes…" : this.q ? "Nobody by that name." : this.quiet ? "Press “Talked today” on someone's card and they will show up here." : "No X handles found in your notes.";
      el.createEl("p", { cls: "pc-dim", text: why });
    }
    for (const x of all.slice(0, LIMIT)) {
      const r = el.createEl("button", { cls: "pc-person" });
      r.createSpan({ cls: "pc-at", text: `@${names[x.key]?.handle ?? x.key}` });
      r.createSpan({ cls: "pc-dim", text: x.talked ? talkedText(x.talked) : String(x.count) });
      r.onclick = () => this.p.show(x.key, r);
    }
    if (all.length > LIMIT) el.createEl("p", { cls: "pc-dim", text: `And ${all.length - LIMIT} more. Search to find them.` });
  }
}
