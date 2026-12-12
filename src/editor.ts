import { syntaxTree } from "@codemirror/language";
import { RangeSetBuilder } from "@codemirror/state";
import { Decoration, ViewPlugin, type DecorationSet, type EditorView, type ViewUpdate } from "@codemirror/view";
import { findHandles } from "./handles";

// Marks handles in the visible part of the editor. The marks only carry a class and the handle.
export function handleMarks(skip: (handle: string) => boolean) {
  const build = (view: EditorView): DecorationSet => {
    const b = new RangeSetBuilder<Decoration>(), tree = syntaxTree(view.state);
    let done = -1; // visible ranges can share a line
    for (const { from, to } of view.visibleRanges) {
      for (let pos = from; pos <= to; ) {
        const line = view.state.doc.lineAt(pos);
        pos = line.to + 1;
        if (line.from <= done) continue;
        done = line.from;
        for (const h of findHandles(line.text)) {
          const at = line.from + h.start;
          if (skip(h.handle) || /code|frontmatter/i.test(tree.resolveInner(at + 1, 1).name)) continue;
          b.add(at, line.from + h.end, Decoration.mark({ class: "pc-handle", attributes: { "data-pc": h.handle } }));
        }
      }
    }
    return b.finish();
  };
  return ViewPlugin.fromClass(class {
    decorations: DecorationSet;
    constructor(view: EditorView) { this.decorations = build(view); }
    update(u: ViewUpdate) {
      if (u.docChanged || u.viewportChanged || syntaxTree(u.startState) !== syntaxTree(u.state)) this.decorations = build(u.view);
    }
  }, { decorations: (v) => v.decorations });
}
