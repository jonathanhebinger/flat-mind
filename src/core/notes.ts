import { App, TFile, normalizePath } from "obsidian";
import { formatWikilink, parseLink, splitBasename, toList } from "./links";

export type Frontmatter = Record<string, unknown>;

/** Normalise un chemin de dossier relatif au coffre : sans barre initiale ni finale, "" pour la racine. */
export function cleanFolder(folder: string): string {
  const trimmed = folder.trim().replace(/\\/g, "/").replace(/^\/+|\/+$/g, "");
  return trimmed ? normalizePath(trimmed) : "";
}

/**
 * Accès commun aux notes : frontmatter, titres, résolution de liens et identifiants.
 * Tout est limité au périmètre Flat Mind : le dossier racine et ses sous-dossiers.
 */
export class NoteService {
  /** @param rootFolder dossier racine de Flat Mind, relu à chaque appel ("" = tout le coffre). */
  constructor(
    private app: App,
    private rootFolder: () => string = () => "",
  ) {}

  /** Dossier racine du périmètre, normalisé ("" = tout le coffre). */
  root(): string {
    return cleanFolder(this.rootFolder());
  }

  /** Vrai si le chemin est dans le dossier racine ou l'un de ses sous-dossiers. Ne lit aucune métadonnée. */
  inScope(path: string): boolean {
    const root = this.root();
    return !root || path.startsWith(root + "/");
  }

  /** Chemin dans le coffre d'un chemin relatif au dossier racine. */
  scopedPath(relative: string): string {
    const root = this.root();
    const rel = cleanFolder(relative);
    if (!root) return rel;
    return rel ? `${root}/${rel}` : root;
  }

  /** Vrai pour le dossier racine lui-même et ses sous-dossiers. */
  folderInScope(path: string): boolean {
    const root = this.root();
    return !root || path === root || path.startsWith(root + "/");
  }

  /** Chemin relatif au dossier racine ; `path` doit être dans le périmètre (le dossier racine donne ""). */
  relativePath(path: string): string {
    const root = this.root();
    if (path === "/" || (root && path === root)) return "";
    return root && path.startsWith(root + "/") ? path.slice(root.length + 1) : path;
  }

  /** Notes Markdown du périmètre. Le filtre porte sur le chemin, avant toute lecture du cache. */
  markdownFiles(): TFile[] {
    return this.app.vault.getMarkdownFiles().filter((f) => this.inScope(f.path));
  }

  frontmatter(file: TFile): Frontmatter | undefined {
    return this.app.metadataCache.getFileCache(file)?.frontmatter as Frontmatter | undefined;
  }

  fileByPath(path: string): TFile | null {
    const file = this.app.vault.getAbstractFileByPath(path);
    return file instanceof TFile ? file : null;
  }

  /** Titre affiché : `Name`, sinon le nom de fichier sans suffixe d'identité. */
  displayName(file: TFile): string {
    const fm = this.frontmatter(file);
    const name = fm?.Name;
    if (typeof name === "string" && name.trim()) return name.trim();
    if (typeof name === "number") return String(name);
    return splitBasename(file.basename).title;
  }

  noteId(file: TFile): string | null {
    const id = this.frontmatter(file)?.id;
    if (id === null || id === undefined || id === "") return null;
    return String(id);
  }

  /**
   * Résout une valeur de frontmatter vers un fichier, comme Obsidian : lien [[…]] (alias compris),
   * lien Markdown ou chemin de lien écrit en texte. Une cible hors du périmètre n'est pas résolue.
   */
  resolve(value: unknown, sourcePath: string): TFile | null {
    const link = parseLink(value);
    if (!link) return null;
    const dest = this.app.metadataCache.getFirstLinkpathDest(link.linkpath, sourcePath);
    return dest && dest.extension === "md" && this.inScope(dest.path) ? dest : null;
  }

  /**
   * Note désignée par un réglage : chemin relatif au dossier Flat Mind (avec ou sans `.md`), sinon
   * lien ou nom de note.
   */
  resolveSetting(value: string): TFile | null {
    if (!value.trim()) return null;
    const scoped = this.scopedPath(value);
    return this.fileByPath(scoped) ?? this.fileByPath(`${scoped}.md`) ?? this.resolve(value, "");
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

  /** Lien de frontmatter vers `target`, au format du coffre : `[[<cible>|<titre>]]`. */
  linkTo(target: TFile, sourcePath: string): string {
    const linktext = this.app.metadataCache.fileToLinktext(target, sourcePath, true);
    return formatWikilink(linktext, this.displayName(target));
  }

  /**
   * Identifiant suivant : base 36 en majuscules, supérieur à tous les `id` et suffixes existants
   * et à tous ceux déjà attribués pendant la session. Un identifiant attribué n'est jamais redonné,
   * même si sa note n'est pas encore écrite (création en attente d'un template) ou si l'écriture a
   * échoué : deux créations simultanées reçoivent toujours deux valeurs distinctes. Appel
   * synchrone, réservé avant toute attente. `0` reste réservé aux fichiers système.
   */
  nextId(): string {
    let max = this.lastIssued;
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
    this.lastIssued = max + 1;
    return this.lastIssued.toString(36).toUpperCase();
  }

  /** Plus grand identifiant attribué pendant la session (base 10). */
  private lastIssued = 0;

  /** Alias Obsidian de la note (`aliases` ou `alias`), sans le titre affiché. */
  aliases(file: TFile): string[] {
    const fm = this.frontmatter(file);
    const raw = [...toList(fm?.aliases), ...toList(fm?.alias)];
    const name = this.displayName(file);
    return [...new Set(raw.filter((a): a is string | number => typeof a === "string" || typeof a === "number").map(String))].filter(
      (a) => a.trim() && a !== name,
    );
  }

  /** Texte de recherche d'une note : titre affiché, nom de fichier et alias. */
  searchText(file: TFile): string {
    return [...new Set([this.displayName(file), file.basename, ...this.aliases(file)])].join(" · ");
  }

  /** Identifiant d'une note : `id`, sinon le suffixe de son nom de fichier s'il en a la forme. */
  existingId(file: TFile): string | null {
    const suffix = splitBasename(file.basename).id;
    return this.noteId(file) ?? (suffix && /^[0-9A-Z]+$/i.test(suffix) ? suffix : null);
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
