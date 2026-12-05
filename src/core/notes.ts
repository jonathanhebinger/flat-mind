import { App, TFile } from "obsidian";
import { formatWikilink, parseLink, splitBasename, toList } from "./links";

export type Frontmatter = Record<string, unknown>;

/** Accès commun aux notes : frontmatter, titres, résolution de liens et identifiants. */
export class NoteService {
  private nameIndex: Map<string, TFile> | null = null;

  constructor(private app: App) {}

  /** À appeler quand le contenu du coffre change (invalide l'index des titres). */
  invalidate(): void {
    this.nameIndex = null;
  }

  markdownFiles(): TFile[] {
    return this.app.vault.getMarkdownFiles();
  }

  frontmatter(file: TFile): Frontmatter | undefined {
    return this.app.metadataCache.getFileCache(file)?.frontmatter as Frontmatter | undefined;
  }

  fileByPath(path: string): TFile | null {
    const file = this.app.vault.getAbstractFileByPath(path);
    return file instanceof TFile ? file : null;
  }

  /** Titre affiché : `Name`, sinon l'ancien `Nom`, sinon le nom de fichier sans suffixe d'identité. */
  displayName(file: TFile): string {
    const fm = this.frontmatter(file);
    const name = fm?.Name;
    if (typeof name === "string" && name.trim()) return name.trim();
    if (typeof name === "number") return String(name);
    const legacy = fm?.Nom;
    if (typeof legacy === "string" && legacy.trim()) return splitBasename(legacy.trim()).title;
    return splitBasename(file.basename).title;
  }

  noteId(file: TFile): string | null {
    const id = this.frontmatter(file)?.id;
    if (id === null || id === undefined || id === "") return null;
    return String(id);
  }

  /**
   * Résout une valeur de frontmatter vers un fichier : lien Obsidian ([[…]], alias compris),
   * lien Markdown, ou texte brut (nom de fichier, puis `Name` / alias).
   */
  resolve(value: unknown, sourcePath: string): TFile | null {
    const link = parseLink(value);
    if (!link) return null;
    const dest = this.app.metadataCache.getFirstLinkpathDest(link.linkpath, sourcePath);
    if (dest && dest.extension === "md") return dest;
    if (!link.explicit) return this.byName(link.linkpath);
    return null;
  }

  /** Résout une liste de valeurs ; renvoie les fichiers distincts et les valeurs non résolues. */
  resolveList(value: unknown, sourcePath: string): { files: TFile[]; missing: string[] } {
    const files: TFile[] = [];
    const missing: string[] = [];
    const seen = new Set<string>();
    for (const item of toList(value)) {
      const file = this.resolve(item, sourcePath);
      if (file) {
        if (!seen.has(file.path)) {
          seen.add(file.path);
          files.push(file);
        }
      } else {
        const link = parseLink(item);
        if (link) missing.push(typeof item === "string" ? item : String(item));
      }
    }
    return { files, missing };
  }

  private byName(name: string): TFile | null {
    if (!this.nameIndex) {
      const index = new Map<string, TFile>();
      const files = [...this.markdownFiles()].sort((a, b) => a.path.localeCompare(b.path));
      for (const file of files) {
        const fm = this.frontmatter(file);
        const keys = [this.displayName(file), ...toList(fm?.aliases).map(String)];
        for (const key of keys) {
          const k = key.trim().toLowerCase();
          if (k && !index.has(k)) index.set(k, file);
        }
      }
      this.nameIndex = index;
    }
    return this.nameIndex.get(name.trim().toLowerCase()) ?? null;
  }

  /** Lien de frontmatter vers `target`, au format du coffre : `[[<cible>|<titre>]]`. */
  linkTo(target: TFile, sourcePath: string): string {
    const linktext = this.app.metadataCache.fileToLinktext(target, sourcePath, true);
    return formatWikilink(linktext, this.displayName(target));
  }

  /** Identifiant suivant : base 36 en majuscules, supérieur à tous les `id` et suffixes existants. */
  nextId(): string {
    let max = 0;
    const consider = (raw: string | null | undefined) => {
      if (!raw) return;
      const v = String(raw).trim().toUpperCase();
      if (!/^[0-9A-Z]+$/.test(v)) return;
      const n = parseInt(v, 36);
      if (Number.isFinite(n) && n > max) max = n;
    };
    for (const file of this.markdownFiles()) {
      const id = this.frontmatter(file)?.id;
      if (id !== null && id !== undefined) consider(String(id));
      consider(splitBasename(file.basename).id);
    }
    return (max + 1).toString(36).toUpperCase();
  }

  /** Vrai si le fichier est une fiche gérée (identité, type ou période de journal). */
  isManaged(file: TFile): boolean {
    const fm = this.frontmatter(file);
    if (!fm) return false;
    return fm.id !== undefined || fm.Type !== undefined || fm["Période"] !== undefined;
  }
}

export function sortByName<T>(items: T[], name: (item: T) => string): T[] {
  return items.sort((a, b) => name(a).localeCompare(name(b), "fr", { numeric: true, sensitivity: "base" }));
}
