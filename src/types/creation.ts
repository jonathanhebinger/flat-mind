import { App, Notice, TFile, getFrontMatterInfo, normalizePath, parseYaml, stringifyYaml } from "obsidian";
import { composeBasename } from "../core/links";
import { formatDate, formatDay, formatTimestamp, today } from "../core/dates";
import type { NoteService } from "../core/notes";
import type { FolderTypeRule } from "../settings";
import { emptyValue } from "./model";
import type { TypeRegistry } from "./registry";

export interface TypeSuggestion {
  typePath: string | null;
  reason: string | null;
}

/**
 * Priorité de préremplissage : le premier parent (dans l'ordre de Parents) qui propose un type
 * l'emporte ; à défaut, la règle de dossier la plus précise.
 */
export function pickTypeRule(
  parentRules: { parentName: string; typePath: string | null }[],
  folderRule: { folder: string; typePath: string | null } | null,
): TypeSuggestion {
  for (const rule of parentRules) {
    if (rule.typePath) return { typePath: rule.typePath, reason: `proposé par le parent « ${rule.parentName} »` };
  }
  if (folderRule?.typePath) return { typePath: folderRule.typePath, reason: `proposé par le dossier « ${folderRule.folder || "/"} »` };
  return { typePath: null, reason: null };
}

/** Règle de dossier la plus précise qui couvre `folder` (sous-dossiers compris ; chemins relatifs au dossier Flat Mind). */
export function matchFolderRule(rules: FolderTypeRule[], folder: string): FolderTypeRule | null {
  const norm = (f: string) => f.replace(/^\/+|\/+$/g, "");
  const target = norm(folder);
  let best: FolderTypeRule | null = null;
  for (const rule of rules) {
    if (!rule.type) continue;
    const f = norm(rule.folder);
    const covers = f === "" || target === f || target.startsWith(f + "/");
    if (covers && (!best || f.length > norm(best.folder).length)) best = rule;
  }
  return best;
}

export function fillTemplate(text: string, vars: Record<string, string>): string {
  return text.replace(/\{\{\s*(\w+)\s*\}\}/g, (all, name: string) => vars[name] ?? all);
}

export function templateVars(title: string, now = new Date()): Record<string, string> {
  const ts = formatTimestamp(now);
  return { title, date: formatDate(today(now)), time: ts.slice(11), datetime: ts };
}

/** Sépare une note template en frontmatter et corps. */
export function splitTemplate(content: string): { frontmatter: Record<string, unknown>; body: string } {
  const info = getFrontMatterInfo(content);
  if (!info.exists) return { frontmatter: {}, body: content };
  let fm: Record<string, unknown> = {};
  try {
    const parsed = parseYaml(info.frontmatter);
    if (parsed && typeof parsed === "object") fm = parsed as Record<string, unknown>;
  } catch {
    fm = {};
  }
  return { frontmatter: fm, body: content.slice(info.contentStart) };
}

export function composeNote(frontmatter: Record<string, unknown>, body: string): string {
  return `---\n${stringifyYaml(frontmatter)}---\n${body}`;
}

export interface CreateNoteOptions {
  name: string;
  type: TFile | null;
  parents: TFile[];
  folder: string;
  /** Ajoute `Créé le` (module Horodatage actif). */
  stampCreation: boolean;
}

/** Création de fiches : identité, type, parents, champs vides et template du type. */
export class NoteCreator {
  constructor(
    private app: App,
    private notes: NoteService,
    private registry: TypeRegistry,
  ) {}

  /** Type proposé par un parent : le parent lui-même s'il est une note de type. */
  parentType(parent: TFile): TFile | null {
    return this.registry.isType(parent) ? parent : null;
  }

  suggestType(parents: TFile[], folder: string, rules: FolderTypeRule[]): TypeSuggestion {
    const parentRules = parents.map((p) => ({ parentName: this.notes.displayName(p), typePath: this.parentType(p)?.path ?? null }));
    const rule = matchFolderRule(rules, folder);
    let folderRule: { folder: string; typePath: string | null } | null = null;
    if (rule) {
      const t = this.notes.resolve(rule.type, "");
      folderRule = { folder: rule.folder, typePath: t && this.registry.isType(t) ? t.path : null };
    }
    return pickTypeRule(parentRules, folderRule);
  }

  /**
   * Template effectif du type introuvable (déclaré par le type ou hérité) : message qui nomme la
   * référence et le type qui la déclare. Null sans template ou avec un template valide.
   */
  templateProblem(typePath: string | null, done = false): string | null {
    if (!typePath) return null;
    const resolved = this.registry.current.resolveType(typePath);
    const owner = resolved?.templateOwner;
    if (!resolved || !owner) return null;
    if (this.notes.resolve(resolved.templateRaw, owner.path)) return null;
    const raw = typeof resolved.templateRaw === "string" ? resolved.templateRaw : JSON.stringify(resolved.templateRaw);
    const by = owner.path === typePath ? `le type « ${owner.name} »` : `le type parent « ${owner.name} » (hérité)`;
    return `Template introuvable « ${raw} », déclaré par ${by} : la fiche ${done ? "a été créée" : "sera créée"} avec ses champs, sans le contenu du template.`;
  }

  async create(options: CreateNoteOptions): Promise<TFile> {
    const name = options.name.trim();
    const id = this.notes.nextId();
    // `options.folder` est relatif au dossier Flat Mind : la fiche reste dans le périmètre.
    const folder = this.notes.scopedPath(options.folder);
    const path = normalizePath(`${folder ? folder + "/" : ""}${composeBasename(name, id)}.md`);
    if (this.app.vault.getAbstractFileByPath(path)) throw new Error(`« ${path} » existe déjà.`);
    if (folder && !this.app.vault.getAbstractFileByPath(folder)) await this.app.vault.createFolder(folder);

    const fm: Record<string, unknown> = { id, Name: name };
    if (options.type) fm.Type = this.notes.linkTo(options.type, path);
    fm.Parents = options.parents.map((p) => this.notes.linkTo(p, path));
    fm.aliases = [name];
    if (options.stampCreation) fm["Créé le"] = formatDay();

    let body = "";
    const resolved = options.type ? this.registry.current.resolveType(options.type.path) : null;
    if (resolved) {
      for (const field of resolved.fields) fm[field.key] = emptyValue(field);
      if (resolved.templateOwner) {
        const template = this.notes.resolve(resolved.templateRaw, resolved.templateOwner.path);
        if (template) {
          const parsed = splitTemplate(await this.app.vault.read(template));
          for (const [k, v] of Object.entries(parsed.frontmatter)) {
            if (fm[k] === undefined || fm[k] === null || (Array.isArray(fm[k]) && (fm[k] as unknown[]).length === 0)) fm[k] = v;
          }
          body = fillTemplate(parsed.body, templateVars(name));
        }
      }
    }
    const file = await this.app.vault.create(path, composeNote(fm, body));
    const problem = this.templateProblem(options.type?.path ?? null, true);
    if (problem) new Notice(problem, 10000);
    return file;
  }
}

export function slug(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

export function randomId(prefix: string): string {
  const hex = Array.from({ length: 10 }, () => Math.floor(Math.random() * 16).toString(16)).join("");
  return `${prefix}_${hex}`;
}
