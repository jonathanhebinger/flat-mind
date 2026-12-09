import { App, Notice, TFile } from "obsidian";
import { parseLink, toList } from "../core/links";
import type { NoteService } from "../core/notes";
import { confirm } from "../ui/suggest";
import type { FieldDef } from "./model";
import type { TypeRegistry } from "./registry";
import { addLinkValue, diffSets, removeLinkValue } from "./relations";

interface Endpoint {
  field: FieldDef;
  /** Cibles résolues. */
  targets: Set<string>;
  /** Valeurs non résolues. */
  missing: Set<string>;
}

/** Relations de la note selon son type au moment de l'instantané. */
type Snapshot = Map<string, Endpoint>;

export interface SyncReport {
  written: number;
  failures: string[];
}

/** Inverse à une seule valeur déjà occupé par d'autres fiches. */
interface Conflict {
  inverse: FieldDef;
  occupants: TFile[];
}

/**
 * Tient les liens inverses à jour. Toute modification d'une relation (panneau, propriétés
 * d'Obsidian, édition du YAML, changement de `Type`) est comparée à l'état précédent de la note :
 * un ajout écrit le lien inverse sur la cible, un retrait l'enlève. Une note créée après le
 * démarrage part d'un état vide : les relations préremplies par un template ont leur inverse. Le
 * chargement initial n'écrit rien.
 */
export class RelationSync {
  private state = new Map<string, Snapshot>();
  /** Notes créées depuis le démarrage, pas encore lues. */
  private fresh = new Set<string>();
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

  /** Note créée pendant la session : son premier état est comparé à un état vide. */
  onCreate(path: string): void {
    this.state.delete(path);
    this.fresh.add(path);
  }

  /** Champs de relation du type de la note. */
  endpointsOf(file: TFile): FieldDef[] {
    return this.registry.typeOf(file).type?.fields.filter((f) => f.kind === "relation") ?? [];
  }

  private snapshot(file: TFile): Snapshot {
    const fm = this.notes.frontmatter(file);
    const snap: Snapshot = new Map();
    for (const field of this.endpointsOf(file)) {
      const { files, missing } = this.notes.resolveList(fm?.[field.key], file.path);
      snap.set(field.key, { field, targets: new Set(files.map((f) => f.path)), missing: new Set(missing) });
    }
    return snap;
  }

  onRename(oldPath: string, newPath: string): void {
    const own = this.state.get(oldPath);
    if (own) {
      this.state.delete(oldPath);
      this.state.set(newPath, own);
    }
    if (this.fresh.delete(oldPath)) this.fresh.add(newPath);
    for (const snap of this.state.values()) {
      for (const { targets } of snap.values()) {
        if (targets.delete(oldPath)) targets.add(newPath);
      }
    }
  }

  onDelete(path: string): void {
    this.state.delete(path);
    this.fresh.delete(path);
  }

  /** Compare la note à son état précédent et répercute les ajouts et retraits sur les cibles. */
  async onChanged(file: TFile): Promise<SyncReport> {
    const report: SyncReport = { written: 0, failures: [] };
    let previous = this.state.get(file.path);
    const next = this.snapshot(file);
    this.state.set(file.path, next);
    if (!previous) {
      if (!this.fresh.delete(file.path)) return report;
      previous = new Map();
    }
    for (const key of new Set([...previous.keys(), ...next.keys()])) {
      const before = previous.get(key);
      const after = next.get(key);
      if (after) {
        for (const value of diffSets(before?.missing, after.missing).added) {
          report.failures.push(`${after.field.name} : cible introuvable « ${value} ».`);
        }
      }
      // Même relation, même inverse : seuls les liens ajoutés ou retirés comptent. Sinon (changement
      // de Type ou de définition), les inverses de l'ancienne relation sont retirés et ceux de la
      // nouvelle écrits ; les valeurs restent dans la note.
      const sameInverse = before && after && before.field.inverse === after.field.inverse && before.field.targetPath === after.field.targetPath;
      if (sameInverse) {
        if (!after.field.inverse) continue;
        const { added, removed } = diffSets(before.targets, after.targets);
        for (const path of added) await this.applyInverse(file, after.field, path, true, report, true);
        for (const path of removed) await this.applyInverse(file, after.field, path, false, report, true);
        continue;
      }
      if (before?.field.inverse) for (const path of before.targets) await this.applyInverse(file, before.field, path, false, report, true);
      if (after?.field.inverse) for (const path of after.targets) await this.applyInverse(file, after.field, path, true, report, true);
    }
    if (report.failures.length) {
      new Notice(`Flat Mind — relations :\n${report.failures.join("\n")}`, 8000);
    }
    return report;
  }

  /** Inverse à une seule valeur de la cible déjà occupé par d'autres fiches que `source`. */
  private conflictOn(source: TFile, e: FieldDef, target: TFile): Conflict | null {
    const inverse = this.endpointsOf(target).find((f) => f.key === e.inverse);
    if (!inverse || inverse.multiple) return null;
    const occupants = this.notes
      .resolveList(this.notes.frontmatter(target)?.[inverse.key], target.path)
      .files.filter((f) => f.path !== source.path);
    return occupants.length ? { inverse, occupants } : null;
  }

  /**
   * Inverse à une seule valeur occupé : la décision revient à l'utilisateur avant toute écriture.
   * Remplacer retire aussi la cible de la relation des anciennes fiches ; annuler retire le lien
   * qui vient d'être ajouté sur `source`. Renvoie vrai si l'ajout de l'inverse peut continuer.
   */
  private async settleConflict(source: TFile, e: FieldDef, target: TFile, conflict: Conflict, report: SyncReport): Promise<boolean> {
    const names = (files: TFile[]) => files.map((f) => `« ${this.notes.displayName(f)} »`).join(", ");
    const targetName = this.notes.displayName(target);
    const ok = await confirm(
      this.app,
      "Relation à une seule valeur",
      [
        `« ${targetName} » a déjà ${names(conflict.occupants)} dans ${conflict.inverse.name}, qui n'accepte qu'une valeur.`,
        `Remplacer par « ${this.notes.displayName(source)} » retire aussi « ${targetName} » de ${e.name} chez ${names(conflict.occupants)}.`,
        `Annuler retire « ${targetName} » de ${e.name} chez « ${this.notes.displayName(source)} » ; les autres fiches ne changent pas.`,
      ].join("\n"),
      "Remplacer",
    );
    try {
      if (!ok) {
        await this.removeTarget(source, e, this.notes.linkTo(target, source.path));
        return false;
      }
      this.pending++;
      try {
        await this.app.fileManager.processFrontMatter(target, (fm: Record<string, unknown>) => {
          fm[conflict.inverse.key] = [this.notes.linkTo(source, target.path)];
        });
      } finally {
        this.pending--;
      }
      report.written++;
      for (const occupant of conflict.occupants) {
        const back = this.endpointsOf(occupant).find((f) => f.key === (conflict.inverse.inverse ?? e.key));
        if (back) await this.removeTarget(occupant, back, this.notes.linkTo(target, occupant.path));
      }
      return true;
    } catch (error) {
      console.error(error);
      report.failures.push(`Écriture impossible pendant le remplacement sur « ${targetName} ». Lancez « Réparer les relations inverses ».`);
      return false;
    }
  }

  private async applyInverse(
    source: TFile,
    e: FieldDef,
    targetPath: string,
    add: boolean,
    report: SyncReport,
    interactive: boolean,
  ): Promise<void> {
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
    // Le type de la cible doit porter le champ inverse : sinon rien n'est écrit (une valeur qui
    // n'est plus typée, après un changement de Type, reste telle quelle).
    if (!this.endpointsOf(target).some((f) => f.key === inverseKey)) {
      if (add) {
        report.failures.push(
          `« ${this.notes.displayName(target)} » n'a pas le champ ${inverseKey} : lien inverse de ${e.name} non écrit.`,
        );
      }
      return;
    }
    const matches = (v: unknown) => this.notes.resolve(v, target.path)?.path === source.path;
    const current = this.notes.frontmatter(target)?.[inverseKey];
    const present = toList(current).some(matches);
    if (add === present) return;
    if (add) {
      const conflict = this.conflictOn(source, e, target);
      if (conflict) {
        if (!interactive) {
          report.failures.push(
            `Conflit : « ${this.notes.displayName(target)} » › ${conflict.inverse.name} n'accepte qu'une valeur et contient déjà ${conflict.occupants.map((f) => `« ${this.notes.displayName(f)} »`).join(", ")} ; « ${this.notes.displayName(source)} » › ${e.name} la cite aussi.`,
          );
          return;
        }
        await this.settleConflict(source, e, target, conflict, report);
        this.refresh(target);
        return;
      }
    }
    // État de référence de la cible mis à jour avant l'écriture : l'écho de cette écriture ne doit
    // pas être pris pour une modification à répercuter.
    const set = this.state.get(target.path)?.get(inverseKey)?.targets;
    const toggle = (on: boolean) => {
      if (!set) return;
      if (on) set.add(source.path);
      else set.delete(source.path);
    };
    toggle(add);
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
    } catch (error) {
      toggle(!add);
      console.error(error);
      report.failures.push(
        `Écriture du lien inverse impossible sur « ${target.path} ». Lancez « Réparer les relations inverses » pour reprendre.`,
      );
    } finally {
      this.pending--;
    }
  }

  /** Après un remplacement, l'état de référence de la cible est celui écrit. */
  private refresh(file: TFile): void {
    this.state.set(file.path, this.snapshot(file));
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
   * ajouté de l'autre côté s'il manque et si son sens est sans ambiguïté. Aucun lien n'est
   * supprimé : les conflits de cardinalité et les inverses orphelins sont seulement signalés.
   */
  async repair(): Promise<SyncReport> {
    const report: SyncReport = { written: 0, failures: [] };
    const files = this.notes.markdownFiles();
    for (const file of files) {
      const fm = this.notes.frontmatter(file);
      for (const e of this.endpointsOf(file)) {
        if (!e.inverse) continue;
        for (const target of this.notes.resolveList(fm?.[e.key], file.path).files) {
          await this.applyInverse(file, e, target.path, true, report, false);
        }
      }
    }
    // Inverses orphelins : une valeur d'un champ inverse (qui ne déclare pas d'Inverse en retour)
    // sans le lien direct correspondant chez la fiche citée.
    const defs = [...this.registry.current.defs.values()];
    for (const file of files) {
      const typePath = this.registry.typeOf(file).type?.def.path ?? null;
      const fm = this.notes.frontmatter(file);
      for (const i of this.endpointsOf(file)) {
        if (i.inverse) continue;
        const forward = defs.flatMap((d) => d.fields).filter((f) => f.inverse === i.key && this.registry.current.isCompatible(typePath, f.targetPath));
        if (!forward.length) continue;
        for (const cited of this.notes.resolveList(fm?.[i.key], file.path).files) {
          const linked = this.endpointsOf(cited).some(
            (f) => f.inverse === i.key && this.notes.resolveList(this.notes.frontmatter(cited)?.[f.key], cited.path).files.some((t) => t.path === file.path),
          );
          if (!linked) {
            report.failures.push(
              `Inverse orphelin : « ${this.notes.displayName(file)} » › ${i.name} cite « ${this.notes.displayName(cited)} », qui ne la cite pas dans ${forward.map((f) => f.name).join(" ou ")}.`,
            );
          }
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
