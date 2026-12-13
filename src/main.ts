import { MarkdownView, Notice, Plugin, PluginSettingTab, Setting, TFile, WorkspaceLeaf, normalizePath, requestUrl, type App, type TAbstractFile } from "obsidian";
import { Card } from "./card";
import { handleMarks } from "./editor";
import { findHandles, readProfile, scan, type Mention, type Profile } from "./handles";
import { PeopleView, VIEW } from "./people";

const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36";
interface Data { folder: string; ignore: string; hidden: string[]; profiles: Record<string, Profile> }
const DEFAULTS: Data = { folder: "People", ignore: "", hidden: [], profiles: {} };
export type Look = { profile?: Profile; error?: string };

export default class PeopleCards extends Plugin {
  data: Data = structuredClone(DEFAULTS);
  ready = false;
  private byFile = new Map<string, Map<string, Mention[]>>();
  private loading = new Map<string, Promise<Look>>();
  private card: Card | null = null;
  private redraw = 0;

  async onload() {
    this.data = { ...structuredClone(DEFAULTS), ...((await this.loadData()) as Partial<Data> | null) };
    this.registerView(VIEW, (l) => new PeopleView(l, this));
    this.addRibbonIcon("contact-round", "People from X", () => void this.openList());
    this.addCommand({ id: "people", name: "Show people", callback: () => void this.openList() });
    this.addSettingTab(new Tab(this.app, this));
    this.registerEditorExtension(handleMarks((h) => this.isHidden(h)));
    this.registerMarkdownPostProcessor((el) => this.wrap(el));
    const listen = (doc: Document) => {
      this.registerDomEvent(doc, "mouseover", (e) => this.over(e));
      this.registerDomEvent(doc, "keydown", (e) => { if (e.key === "Escape") this.close(); });
    };
    this.registerEvent(this.app.workspace.on("window-open", (w) => listen(w.doc)));
    this.app.workspace.onLayoutReady(() => {
      listen(this.app.workspace.rootSplit.doc); // the main window doesn't exist before this point on a cold start
      window.setTimeout(() => void this.index(), 1500);
    });
    const v = this.app.vault;
    this.registerEvent(v.on("modify", (f) => void this.reindex(f)));
    this.registerEvent(v.on("create", (f) => { if (this.ready) void this.reindex(f); }));
    this.registerEvent(v.on("delete", (f) => { if (this.byFile.delete(f.path)) this.changed(); }));
    this.registerEvent(v.on("rename", (f, old) => { this.byFile.delete(old); void this.reindex(f); }));
  }
  onunload() { this.close(); window.clearTimeout(this.redraw); }
  save() { return this.saveData(this.data); }
  isHidden(h: string) { return this.data.hidden.includes(h.toLowerCase()); }

  // ---- what the vault says about people ----
  private ignored(path: string) {
    return this.data.ignore.split("\n").map((s) => s.trim().replace(/\/+$/, "")).some((d) => d && (path === d || path.startsWith(d + "/")));
  }
  private async reindex(f: TAbstractFile, quiet = false) {
    if (!(f instanceof TFile) || f.extension !== "md") return;
    if (this.ignored(f.path) || f.stat.size > 2e6) { this.byFile.delete(f.path); return; }
    const m = scan(f.path, await this.app.vault.cachedRead(f));
    if (m.size) this.byFile.set(f.path, m); else this.byFile.delete(f.path);
    if (!quiet) this.changed();
  }
  async index() {
    this.byFile.clear();
    let n = 0;
    for (const f of this.app.vault.getMarkdownFiles()) {
      try { await this.reindex(f, true); } catch { /* the file went away */ }
      if (++n % 40 === 0) await new Promise((r) => window.setTimeout(r, 0)); // keep the app responsive
    }
    this.ready = true;
    this.changed();
  }
  changed() {
    window.clearTimeout(this.redraw);
    this.redraw = window.setTimeout(() => this.app.workspace.getLeavesOfType(VIEW).forEach((l) => { if (l.view instanceof PeopleView) l.view.draw(); }), 500);
  }
  // Notes edited most recently come first.
  mentions(h: string): Mention[] {
    const k = h.toLowerCase(), own = this.personPath(h).toLowerCase();
    const time = (p: string) => { const f = this.app.vault.getAbstractFileByPath(p); return f instanceof TFile ? f.stat.mtime : 0; };
    return [...this.byFile.values()].flatMap((m) => m.get(k) ?? []).filter((m) => m.path.toLowerCase() !== own).sort((a, b) => time(b.path) - time(a.path) || a.line - b.line);
  }
  people(): { key: string; count: number; talked?: string }[] {
    const n = new Map<string, number>();
    for (const m of this.byFile.values()) for (const [k, l] of m) n.set(k, (n.get(k) ?? 0) + l.length);
    const notes = this.personNotes();
    return [...n].filter(([k]) => !this.isHidden(k)).map(([key, count]) => ({ key, count, talked: this.read(notes.get(key)).talked }));
  }

  // ---- what you write about a person: a plain note with two properties ----
  private personPath(h: string) { return normalizePath(`${this.data.folder}/@${h}.md`); }
  private personNotes(): Map<string, TFile> {
    const out = new Map<string, TFile>();
    for (const c of this.app.vault.getFolderByPath(normalizePath(this.data.folder))?.children ?? []) if (c instanceof TFile && c.name.startsWith("@") && c.extension === "md") out.set(c.basename.slice(1).toLowerCase(), c);
    return out;
  }
  private read(f?: TFile) {
    const fm = f && this.app.metadataCache.getFileCache(f)?.frontmatter;
    return { memo: fm?.memo ? String(fm.memo) : "", talked: fm?.talked ? String(fm.talked) : undefined };
  }
  person(h: string) { return this.read(this.personNotes().get(h.toLowerCase())); }
  async personNote(h: string): Promise<TFile> {
    const have = this.personNotes().get(h.toLowerCase());
    if (have) return have;
    let cur = "";
    for (const part of normalizePath(this.data.folder).split("/")) {
      cur = cur ? `${cur}/${part}` : part;
      if (!this.app.vault.getAbstractFileByPath(cur)) await this.app.vault.createFolder(cur);
    }
    const p = this.data.profiles[h.toLowerCase()], name = p?.handle ?? h;
    return this.app.vault.create(this.personPath(name), `---\nmemo: ""\ntalked: ""\n---\n\n# ${p?.name ?? name}\n\nhttps://x.com/${name}\n`);
  }
  async setPerson(h: string, patch: { memo?: string; talked?: string }) {
    const f = await this.personNote(h);
    await this.app.fileManager.processFrontMatter(f, (fm) => { Object.assign(fm, patch); });
    this.changed();
  }

  // ---- what X says: the public page, kept for a day ----
  async look(h: string): Promise<Look> {
    const k = h.toLowerCase(), old = this.data.profiles[k];
    if (old?.badge !== undefined && Date.now() - old.at < 864e5) return { profile: old };
    const busy = this.loading.get(k);
    if (busy) return busy;
    const job = this.fetch(h, old).finally(() => this.loading.delete(k));
    this.loading.set(k, job);
    return job;
  }
  private async fetch(h: string, old?: Profile): Promise<Look> {
    try {
      const r = await requestUrl({ url: `https://x.com/${h}`, headers: { "User-Agent": UA, "Accept-Language": "en-US,en;q=0.9" }, throw: false });
      if (r.status === 404) return { error: "No such account on X." };
      if (r.status !== 200) return { profile: old, error: r.status === 429 ? "X asked to slow down. Try again in a few minutes." : `X answered ${r.status}.` };
      const p = readProfile(new DOMParser().parseFromString(r.text, "text/html"), h);
      if (!p) return { profile: old, error: />Account suspended</.test(r.text) ? "X suspended this account." : "This profile is closed, or X changed its page." };
      this.data.profiles[h.toLowerCase()] = p;
      this.data.profiles = Object.fromEntries(Object.entries(this.data.profiles).sort((a, b) => b[1].at - a[1].at).slice(0, 400));
      await this.save();
      return { profile: p };
    } catch { return { profile: old, error: "No connection to X." }; }
  }

  // ---- showing the card ----
  private wrap(el: HTMLElement) {
    const doc = el.ownerDocument, walk = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT), nodes: Text[] = [];
    while (walk.nextNode()) { const n = walk.currentNode as Text; if (n.data.includes("@") && !n.parentElement?.closest("code, pre, a, .pc-handle")) nodes.push(n); }
    for (const n of nodes) {
      const found = findHandles(n.data).filter((h) => n.data[h.start] === "@" && !this.isHidden(h.handle));
      if (!found.length) continue;
      const frag = doc.createDocumentFragment();
      let at = 0;
      for (const h of found) {
        frag.append(n.data.slice(at, h.start), createSpan({ cls: "pc-handle", text: n.data.slice(h.start, h.end), attr: { "data-pc": h.handle } }));
        at = h.end;
      }
      frag.append(n.data.slice(at));
      n.replaceWith(frag);
    }
  }
  private over(e: MouseEvent) {
    const t = e.target as HTMLElement | null;
    if (!t?.closest) return;
    const mark = t.closest<HTMLElement>("[data-pc]"), link = mark ? null : t.closest<HTMLAnchorElement>("a.external-link");
    const h = mark?.dataset.pc ?? link?.href.match(/^https?:\/\/(?:www\.)?(?:x|twitter)\.com\/(\w{2,15})\/?(?:\?.*)?$/)?.[1];
    if (h && !this.isHidden(h)) this.show(h, (mark ?? link)!, 350);
  }
  show(h: string, anchor: HTMLElement, delay = 0) {
    if (this.card?.isFor(h, anchor)) return;
    this.close();
    this.card = new Card(this, h, anchor, delay);
  }
  close() { this.card?.destroy(); this.card = null; }
  closed(c: Card) { if (this.card === c) this.card = null; }

  async jump(m: Mention) {
    const f = this.app.vault.getAbstractFileByPath(m.path);
    if (!(f instanceof TFile)) return;
    this.close();
    const leaf = this.app.workspace.getLeaf("tab");
    await leaf.openFile(f, { eState: { line: m.line } });
    if (leaf.view instanceof MarkdownView && leaf.view.getMode() === "source") leaf.view.editor.setCursor({ line: m.line, ch: 0 });
  }
  async hide(h: string) {
    this.data.hidden.push(h.toLowerCase());
    await this.save();
    this.close(); this.changed(); this.app.workspace.updateOptions();
    new Notice(`@${h} is hidden. You can bring it back in settings.`);
  }
  async openList() {
    const ws = this.app.workspace;
    let l: WorkspaceLeaf | null = ws.getLeavesOfType(VIEW)[0] ?? null;
    if (!l) { l = ws.getRightLeaf(false); await l?.setViewState({ type: VIEW, active: true }); }
    if (l) await ws.revealLeaf(l);
  }
}

class Tab extends PluginSettingTab {
  constructor(app: App, private p: PeopleCards) { super(app, p); }
  display() {
    const el = this.containerEl, d = this.p.data;
    el.empty();
    new Setting(el).setName("Folder for person notes").addText((t) => t.setValue(d.folder).onChange(async (v) => { d.folder = v.trim() || DEFAULTS.folder; await this.p.save(); }));
    new Setting(el).setName("Folders to leave out").setDesc("One per line. Handy for imported bookmarks and archives.").addTextArea((t) => {
      t.setValue(d.ignore).onChange(async (v) => { d.ignore = v; await this.p.save(); });
      t.inputEl.addEventListener("blur", () => void this.p.index());
    });
    new Setting(el).setName("Hidden handles").setDesc("Handles that aren't people on X. Separate with spaces.").addTextArea((t) => t.setValue(d.hidden.join(" ")).onChange(async (v) => {
      d.hidden = v.toLowerCase().split(/[\s,@]+/).filter(Boolean);
      await this.p.save();
      this.p.changed(); this.app.workspace.updateOptions();
    }));
  }
}
