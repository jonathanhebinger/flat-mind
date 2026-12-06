import { Component, Notice, TAbstractFile, TFile, TFolder } from "obsidian";
import { toList } from "./links";
import { rawParents } from "../explorer/hierarchy";
import { confirm } from "../ui/suggest";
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
    workspace.onLayoutReady(() => this.rebuild());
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

  /** Confirmation détaillée, puis mise à la corbeille ; le nettoyage suit l'événement de suppression. */
  async deleteWithConfirmation(file: TFile): Promise<boolean> {
    const name = this.notes.displayName(file);
    const refs = this.referencesTo(file.path);
    const lines = [`Supprimer « ${name} » ? La note va dans la corbeille.`];
    if (refs.length === 0) lines.push("Aucune fiche ne la cite dans Parents ou dans une relation.");
    else {
      lines.push(`Le lien vers « ${name} » sera retiré de :`);
      for (const [source, labels] of this.group(refs)) {
        const f = this.notes.fileByPath(source);
        lines.push(`• ${f ? this.notes.displayName(f) : source} : ${[...new Set(labels)].join(", ")}`);
      }
      lines.push("Les autres valeurs, propriétés et le corps des notes ne changent pas.");
    }
    const ok = await confirm(this.app, "Supprimer la note", lines.join("\n"), "Supprimer");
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

  private group(refs: Reference[]): Map<string, string[]> {
    const map = new Map<string, string[]>();
    for (const r of refs) map.set(r.source, [...(map.get(r.source) ?? []), r.label]);
    return map;
  }

  private async onDeleted(file: TAbstractFile): Promise<CleanupReport> {
    const path = file.path;
    const refs = this.referencesTo(path);
    if (refs.length === 0) return { cleaned: [], failed: [] };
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
    for (const item of work) {
      const file = this.notes.fileByPath(item.source);
      if (!file) continue;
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
        this.pending = this.pending.filter((p) => !(p.source === item.source && p.key === item.key && p.deleted === item.deleted));
      } catch (error) {
        console.error("Flat Mind: nettoyage des liens non écrit", error);
        failed.add(item.source);
        if (!this.pending.some((p) => p.source === item.source && p.key === item.key && p.deleted === item.deleted)) this.pending.push(item);
      }
    }
    return { cleaned: [...cleaned], failed: [...failed] };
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
    const report = await this.apply([...this.pending], true);
    if (report.failed.length) this.warnFailures(report.failed);
    else new Notice(report.cleaned.length ? `Nettoyage relancé : ${report.cleaned.length} note(s).` : "Aucun lien en attente de nettoyage.");
    return report;
  }
}
