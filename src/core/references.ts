import { Component, Notice, TAbstractFile, TFile, TFolder } from "obsidian";
import { toList } from "./links";
import { rawParents } from "../explorer/hierarchy";
import { confirmDeletion, deletionImpact } from "./deletion";
import type FlatMindPlugin from "../main";

/** Lien d'une fiche vers une note, dans `Parents` ou dans un champ relation. */
export interface Reference {
  source: string;
  key: string;
  /** Libellé affiché : `Parents` ou le nom du champ. */
  label: string;
  /** Valeur telle qu'écrite dans le frontmatter. */
  raw: string;
  /** Chemin de la note visée, résolu tant qu'elle existait. */
  target: string;
}

/** Nettoyage non écrit : à relancer. */
interface Pending {
  source: string;
  key: string;
  raws: string[];
  deleted: string;
}

export interface CleanupReport {
  cleaned: string[];
  failed: string[];
  /** Sources hors du dossier Flat Mind actif : rien n'y est écrit, le nettoyage reste en attente. */
  outOfScope: string[];
}

function isPending(x: unknown): x is Pending {
  const p = x as Pending;
  return !!p && typeof p.source === "string" && typeof p.key === "string" && typeof p.deleted === "string" && Array.isArray(p.raws);
}

/**
 * Index des liens de `Parents` et des champs relation des fiches du périmètre. Chaque lien est
 * résolu tant que sa cible existe : après une suppression, on sait exactement quelles valeurs
 * la visaient, alias et notes homonymes compris. Une note supprimée (depuis Flat Mind ou
 * l'explorateur natif) perd ainsi ses liens entrants ; rien d'autre n'est réécrit.
 */
export class ReferenceService extends Component {
  private bySource = new Map<string, Reference[]>();
  private pending: Pending[] = [];
  /** Nom affiché des notes visées, encore connu après leur suppression. */
  private names = new Map<string, string>();
  private initialized = false;

  constructor(private plugin: FlatMindPlugin) {
    super();
    // Nettoyages restés en échec lors d'une session précédente.
    this.pending = plugin.storedCleanups.filter(isPending).map((p) => ({ ...p, raws: p.raws.filter((r) => typeof r === "string") }));
  }

  /** Nettoyages en attente, tels qu'enregistrés dans data.json. */
  get pendingList(): Pending[] {
    return this.pending.map((p) => ({ ...p, raws: [...p.raws] }));
  }

  private persist(): void {
    void this.plugin.saveSettings().catch((error) => console.error("Flat Mind: nettoyages en attente non enregistrés", error));
  }

  private get app() {
    return this.plugin.app;
  }

  private get notes() {
    return this.plugin.notes;
  }

  override onload(): void {
    const { metadataCache, vault, workspace } = this.app;
    this.registerEvent(
      metadataCache.on("changed", (file) => {
        // Une définition de type change les champs relation de toutes ses fiches.
        if (this.plugin.module("types")?.registry.isType(file)) this.rebuild();
        else this.indexFile(file);
      }),
    );
    // Premier index complet du cache ; ensuite, mises à jour note par note.
    this.registerEvent(
      metadataCache.on("resolved", () => {
        if (this.initialized) return;
        this.initialized = true;
        this.rebuild();
      }),
    );
    this.registerEvent(vault.on("create", () => this.rebuild()));
    this.registerEvent(vault.on("rename", () => this.rebuild()));
    this.registerEvent(
      vault.on("delete", (file: TAbstractFile) => {
        void this.onDeleted(file).then(() => this.rebuild());
      }),
    );
    workspace.onLayoutReady(() => {
      this.rebuild();
      if (this.pending.length) {
        new Notice(
          `${this.pending.length} nettoyage(s) de liens vers des notes supprimées en attente. Commande « Relancer le nettoyage des liens vers les notes supprimées ».`,
          10000,
        );
      }
    });
  }

  /** Reconstruit tout l'index (démarrage, changement de module, de type ou de chemins). */
  rebuild(): void {
    this.bySource.clear();
    for (const file of this.notes.markdownFiles()) this.indexFile(file);
  }

  private indexFile(file: TFile): void {
    this.bySource.delete(file.path);
    if (file.extension !== "md" || !this.notes.inScope(file.path)) return;
    const fm = this.notes.frontmatter(file);
    if (!fm) return;
    const refs: Reference[] = [];
    const add = (key: string, label: string, values: unknown[]) => {
      for (const raw of values) {
        if (typeof raw !== "string") continue;
        const target = this.notes.resolve(raw, file.path);
        if (!target || target.path === file.path) continue;
        refs.push({ source: file.path, key, label, raw, target: target.path });
        this.names.set(target.path, this.notes.displayName(target));
      }
    };
    add("Parents", "Parents", rawParents(fm));
    const type = this.plugin.module("types")?.registry.typeOf(file).type;
    for (const f of type?.fields ?? []) {
      if (f.kind === "relation") add(f.key, f.name, toList(fm[f.key]));
    }
    if (refs.length) this.bySource.set(file.path, refs);
  }

  /** Liens d'autres fiches vers `path` (ou vers une note du dossier `path`). */
  referencesTo(path: string): Reference[] {
    const inside = (p: string) => p === path || p.startsWith(`${path}/`);
    return [...this.bySource.values()].flat().filter((r) => inside(r.target) && !inside(r.source));
  }

  /** Confirmation détaillée (arborescence, liens retirés, références signalées), puis mise à la corbeille ; le nettoyage suit l'événement de suppression. */
  async deleteWithConfirmation(file: TFile): Promise<boolean> {
    const name = this.notes.displayName(file);
    const ok = await confirmDeletion(this.app, deletionImpact(this.plugin, this.referencesTo(file.path), file));
    if (!ok) return false;
    try {
      await this.app.fileManager.trashFile(file);
      return true;
    } catch (error) {
      console.error(error);
      new Notice(`Suppression de « ${name} » impossible : aucun lien n'a été retiré.`);
      return false;
    }
  }

  private async onDeleted(file: TAbstractFile): Promise<CleanupReport> {
    const path = file.path;
    const refs = this.referencesTo(path);
    if (refs.length === 0) return { cleaned: [], failed: [], outOfScope: [] };
    const work: Pending[] = [];
    for (const r of refs) {
      const existing = work.find((w) => w.source === r.source && w.key === r.key);
      if (existing) existing.raws.push(r.raw);
      else work.push({ source: r.source, key: r.key, raws: [r.raw], deleted: path });
    }
    const report = await this.apply(work, false);
    const name = file instanceof TFolder ? `du dossier « ${file.name} »` : `« ${this.names.get(path) ?? (file instanceof TFile ? file.basename : file.name)} »`;
    if (report.cleaned.length) new Notice(`Liens vers ${name} retirés de ${report.cleaned.length} note(s).`);
    if (report.failed.length) this.warnFailures(report.failed);
    return report;
  }

  /**
   * Retire les valeurs listées. `strict` (relance) : une valeur qui mène de nouveau à une note
   * existante n'est plus une référence à la note supprimée et reste en place.
   */
  private async apply(work: Pending[], strict: boolean): Promise<CleanupReport> {
    const cleaned = new Set<string>();
    const failed = new Set<string>();
    const outOfScope = new Set<string>();
    const before = this.pending.length;
    const same = (a: Pending, b: Pending) => a.source === b.source && a.key === b.key && a.deleted === b.deleted;
    for (const item of work) {
      const file = this.notes.fileByPath(item.source);
      // Fiche source disparue : plus rien à nettoyer.
      if (!file) {
        this.pending = this.pending.filter((p) => !same(p, item));
        continue;
      }
      // Hors du dossier actif (réglage changé) : aucune écriture, reprise possible plus tard.
      if (!this.notes.inScope(file.path)) {
        outOfScope.add(item.source);
        if (!this.pending.some((p) => same(p, item))) this.pending.push(item);
        continue;
      }
      const raws = new Set(item.raws);
      try {
        await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
          const value = fm[item.key];
          const list = toList(value);
          const next = list.filter((v) => !(typeof v === "string" && raws.has(v) && !(strict && this.notes.resolve(v, file.path))));
          if (next.length === list.length) return;
          fm[item.key] = next;
          cleaned.add(item.source);
        });
        this.pending = this.pending.filter((p) => !same(p, item));
      } catch (error) {
        console.error("Flat Mind: nettoyage des liens non écrit", error);
        failed.add(item.source);
        if (!this.pending.some((p) => same(p, item))) this.pending.push(item);
      }
    }
    if (this.pending.length !== before || failed.size || cleaned.size) this.persist();
    return { cleaned: [...cleaned], failed: [...failed], outOfScope: [...outOfScope] };
  }

  private warnFailures(paths: string[]): void {
    const names = paths.map((p) => {
      const f = this.notes.fileByPath(p);
      return f ? this.notes.displayName(f) : p;
    });
    new Notice(
      `Liens vers une note supprimée non retirés dans :\n${names.join("\n")}\nCommande « Relancer le nettoyage des liens vers les notes supprimées ».`,
      10000,
    );
  }

  /** Nettoyages restés en échec. */
  get pendingCount(): number {
    return this.pending.length;
  }

  /** Relance les nettoyages en échec, sans toucher aux valeurs qui mènent de nouveau à une note. */
  async retry(): Promise<CleanupReport> {
    if (this.pending.length === 0) {
      new Notice("Aucun lien en attente de nettoyage.");
      return { cleaned: [], failed: [], outOfScope: [] };
    }
    const report = await this.apply([...this.pending], true);
    if (report.failed.length) this.warnFailures(report.failed);
    const parts = [`Nettoyage relancé : ${report.cleaned.length} note(s) modifiée(s).`];
    if (this.pending.length) parts.push(`${this.pending.length} en attente.`);
    if (report.outOfScope.length) parts.push(`Hors du dossier Flat Mind, non modifiées : ${report.outOfScope.map((p) => p.split("/").pop()).join(", ")}.`);
    if (!report.failed.length) new Notice(parts.join(" "), 8000);
    return report;
  }
}
