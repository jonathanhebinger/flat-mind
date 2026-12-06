import { App, Notice, TFile } from "obsidian";
import { parseLink, toList } from "../core/links";
import type { NoteService } from "../core/notes";
import type { FieldDef } from "./model";
import type { TypeRegistry } from "./registry";
import { addLinkValue, diffSets, removeLinkValue } from "./relations";

interface Snapshot {
  /** Cibles résolues par clé de relation avec inverse. */
  targets: Map<string, Set<string>>;
  /** Valeurs non résolues par clé de relation. */
  missing: Map<string, Set<string>>;
}

export interface SyncReport {
  written: number;
  failures: string[];
}

/**
 * Tient les liens inverses à jour. Toute modification d'une relation (panneau, propriétés
 * d'Obsidian, édition du YAML) est comparée à l'état précédent de la note : un ajout écrit le
 * lien inverse sur la cible, un retrait l'enlève. Le chargement initial n'écrit rien.
 */
export class RelationSync {
  private state = new Map<string, Snapshot>();
  /** Écritures en cours, pour ignorer leur propre écho. */
  private pending = 0;

  constructor(
    private app: App,
    private notes: NoteService,
    private registry: TypeRegistry,
  ) {}

  init(): void {
    this.state.clear();
    for (const file of this.notes.markdownFiles()) this.state.set(file.path, this.snapshot(file));
  }

  /** Champs de relation du type de la note. */
  endpointsOf(file: TFile): FieldDef[] {
    return this.registry.typeOf(file).type?.fields.filter((f) => f.kind === "relation") ?? [];
  }

  private snapshot(file: TFile): Snapshot {
    const fm = this.notes.frontmatter(file);
    const targets = new Map<string, Set<string>>();
    const missing = new Map<string, Set<string>>();
    for (const e of this.endpointsOf(file)) {
      const { files, missing: absent } = this.notes.resolveList(fm?.[e.key], file.path);
      if (e.inverse) targets.set(e.key, new Set(files.map((f) => f.path)));
      missing.set(e.key, new Set(absent));
    }
    return { targets, missing };
  }

  onRename(oldPath: string, newPath: string): void {
    const own = this.state.get(oldPath);
    if (own) {
      this.state.delete(oldPath);
      this.state.set(newPath, own);
    }
    for (const snap of this.state.values()) {
      for (const set of snap.targets.values()) {
        if (set.delete(oldPath)) set.add(newPath);
      }
    }
  }

  onDelete(path: string): void {
    this.state.delete(path);
  }

  /** Compare la note à son état précédent et répercute les ajouts et retraits sur les cibles. */
  async onChanged(file: TFile): Promise<SyncReport> {
    const report: SyncReport = { written: 0, failures: [] };
    const previous = this.state.get(file.path);
    const next = this.snapshot(file);
    this.state.set(file.path, next);
    if (!previous) return report;
    const endpoints = this.endpointsOf(file);
    for (const e of endpoints) {
      const newlyMissing = diffSets(previous.missing.get(e.key), next.missing.get(e.key) ?? new Set()).added;
      for (const value of newlyMissing) {
        report.failures.push(`${e.name} : cible introuvable « ${value} ».`);
      }
      if (!e.inverse) continue;
      const { added, removed } = diffSets(previous.targets.get(e.key), next.targets.get(e.key) ?? new Set());
      for (const path of added) await this.applyInverse(file, e, path, true, report);
      for (const path of removed) await this.applyInverse(file, e, path, false, report);
    }
    if (report.failures.length) {
      new Notice(`Flat Mind — relations :\n${report.failures.join("\n")}`, 8000);
    }
    return report;
  }

  private async applyInverse(source: TFile, e: FieldDef, targetPath: string, add: boolean, report: SyncReport): Promise<void> {
    const target = this.notes.fileByPath(targetPath);
    if (!target || !e.inverse) return;
    const targetType = this.registry.typeOf(target).type?.def.path ?? null;
    if (add && !this.registry.current.isCompatible(targetType, e.targetPath)) {
      report.failures.push(
        `« ${this.notes.displayName(target)} » n'est pas du type attendu pour ${e.name} : lien inverse non écrit.`,
      );
      return;
    }
    const inverseKey = e.inverse;
    const matches = (v: unknown) => this.notes.resolve(v, target.path)?.path === source.path;
    const current = this.notes.frontmatter(target)?.[inverseKey];
    const present = toList(current).some(matches);
    if (add === present) return;
    try {
      this.pending++;
      await this.app.fileManager.processFrontMatter(target, (fm: Record<string, unknown>) => {
        const value = fm[inverseKey];
        const next = add
          ? addLinkValue(value, this.notes.linkTo(source, target.path), matches, "many")
          : removeLinkValue(value, matches, "many");
        if (next !== value) fm[inverseKey] = next;
      });
      report.written++;
      const snap = this.state.get(target.path);
      const set = snap?.targets.get(inverseKey);
      if (set) {
        if (add) set.add(source.path);
        else set.delete(source.path);
      }
    } catch (error) {
      console.error(error);
      report.failures.push(
        `Écriture du lien inverse impossible sur « ${target.path} ». Lancez « Réparer les relations inverses » pour reprendre.`,
      );
    } finally {
      this.pending--;
    }
  }

  /**
   * Ajoute une cible à une relation de la note (sans doublon). La valeur reste une liste ; sans
   * `Multiple`, le nouveau lien remplace l'ancien. L'inverse suit via onChanged.
   */
  async addTarget(source: TFile, e: FieldDef, target: TFile): Promise<boolean> {
    let changed = false;
    const matches = (v: unknown) => this.notes.resolve(v, source.path)?.path === target.path;
    await this.app.fileManager.processFrontMatter(source, (fm: Record<string, unknown>) => {
      const value = fm[e.key];
      let next: unknown;
      if (!e.multiple) {
        next = toList(value).some(matches) ? value : [this.notes.linkTo(target, source.path)];
      } else {
        next = addLinkValue(value, this.notes.linkTo(target, source.path), matches, "many");
      }
      if (next !== value) {
        fm[e.key] = next;
        changed = true;
      }
    });
    return changed;
  }

  async removeTarget(source: TFile, e: FieldDef, raw: unknown): Promise<boolean> {
    let changed = false;
    const target = this.notes.resolve(raw, source.path);
    const rawText = String(raw);
    const matches = (v: unknown) =>
      target ? this.notes.resolve(v, source.path)?.path === target.path : String(v) === rawText;
    await this.app.fileManager.processFrontMatter(source, (fm: Record<string, unknown>) => {
      const value = fm[e.key];
      const next = removeLinkValue(value, matches, "many");
      if (next !== value) {
        fm[e.key] = next;
        changed = true;
      }
    });
    return changed;
  }

  /**
   * Reprise après échec : pour chaque relation avec inverse, chaque lien présent d'un côté est
   * ajouté de l'autre côté s'il manque. Aucun lien n'est supprimé.
   */
  async repair(): Promise<SyncReport> {
    const report: SyncReport = { written: 0, failures: [] };
    for (const file of this.notes.markdownFiles()) {
      const fm = this.notes.frontmatter(file);
      for (const e of this.endpointsOf(file)) {
        if (!e.inverse) continue;
        for (const target of this.notes.resolveList(fm?.[e.key], file.path).files) {
          await this.applyInverse(file, e, target.path, true, report);
        }
      }
    }
    this.init();
    return report;
  }

  /** Valeurs brutes d'une relation, avec leur fichier résolu. */
  values(file: TFile, e: FieldDef): { raw: unknown; file: TFile | null }[] {
    const fm = this.notes.frontmatter(file);
    return toList(fm?.[e.key])
      .filter((v) => parseLink(v))
      .map((raw) => ({ raw, file: this.notes.resolve(raw, file.path) }));
  }
}
