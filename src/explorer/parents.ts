import { App, TFile } from "obsidian";
import type { NoteService } from "../core/notes";
import { Hierarchy, buildHierarchy, checkAddParent, rawParents } from "./hierarchy";
import type { HierarchyOptions } from "./hierarchy";

export type AddParentResult = "added" | "self" | "duplicate" | "cycle";

/** Lecture du graphe depuis le coffre et écriture des liens de parenté. */
export class ParentService {
  constructor(
    private app: App,
    private notes: NoteService,
  ) {}

  build(options: HierarchyOptions = {}): Hierarchy {
    const files = this.notes.markdownFiles();
    const records = files.map((f) => ({ path: f.path, frontmatter: this.notes.frontmatter(f) }));
    const nameCache = new Map<string, string>();
    const name = (path: string) => {
      let n = nameCache.get(path);
      if (n === undefined) {
        const file = this.notes.fileByPath(path);
        n = file ? this.notes.displayName(file) : path;
        nameCache.set(path, n);
      }
      return n;
    };
    return buildHierarchy(records, (value, source) => this.notes.resolve(value, source)?.path ?? null, name, options);
  }

  /**
   * Ajoute `parent` aux parents de `child`. Les liens existants (y compris ceux lus dans l'ancien
   * champ `Parent`) sont recopiés tels quels dans `Parents` ; le fichier, son nom et son type ne changent pas.
   */
  async addParent(child: TFile, parent: TFile, hierarchy?: Hierarchy): Promise<AddParentResult> {
    const h = hierarchy ?? this.build();
    const check = checkAddParent(h, child.path, parent.path);
    if (check !== "ok") return check;
    let result: AddParentResult = "added";
    await this.app.fileManager.processFrontMatter(child, (fm: Record<string, unknown>) => {
      const existing = rawParents(fm).values;
      if (existing.some((v) => this.notes.resolve(v, child.path)?.path === parent.path)) {
        result = "duplicate";
        return;
      }
      fm.Parents = [...existing, this.notes.linkTo(parent, child.path)];
    });
    return result;
  }

  /** Retire `parent` des parents de `child` (toutes les valeurs qui pointent vers lui). */
  async removeParent(child: TFile, parent: TFile): Promise<boolean> {
    let removed = false;
    await this.app.fileManager.processFrontMatter(child, (fm: Record<string, unknown>) => {
      const existing = rawParents(fm).values;
      const kept = existing.filter((v) => this.notes.resolve(v, child.path)?.path !== parent.path);
      if (kept.length === existing.length) return;
      removed = true;
      fm.Parents = kept;
    });
    return removed;
  }
}

export function describeAddParent(result: AddParentResult, child: string, parent: string): string {
  switch (result) {
    case "added":
      return `« ${child} » est maintenant aussi sous « ${parent} ».`;
    case "duplicate":
      return `« ${parent} » est déjà un parent de « ${child} ».`;
    case "self":
      return "Une note ne peut pas être son propre parent.";
    case "cycle":
      return `« ${parent} » est un descendant de « ${child} » : l'ajout créerait un cycle.`;
  }
}
