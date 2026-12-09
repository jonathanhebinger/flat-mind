import { Notice, TAbstractFile, TFile, parseYaml } from "obsidian";
import { formatDay } from "../core/dates";
import { FeatureModule } from "../core/module";
import { confirm } from "../ui/suggest";
import { CREATED_KEY, MODIFIED_KEY, appendHistory, contentFingerprint, historyHasDays, normalizeHistory } from "./history";

const WRITE_DELAY = 4000;
/** Observations pas encore écrites, gardées hors du coffre pour survivre à un arrêt brutal. */
const STORAGE_KEY = "flat-mind-modified-pending";

/**
 * Historique des modifications dans le frontmatter des fiches gérées (`id`, `Type` ou `Période`).
 * Chaque modification de contenu observée (propriétés ou corps) ajoute son jour civil local
 * (`AAAA-MM-JJ`) dans `Modifié le`, au plus une fois par jour. L'écriture est différée de quelques
 * secondes pour ne pas gêner la saisie ; un jour déjà présent ne provoque aucune écriture.
 */
export class TimestampsModule extends FeatureModule {
  private fingerprints = new Map<string, string>();
  private pending = new Map<string, string[]>();
  /** Observations en cours d'écriture : gardées dans le stockage local jusqu'à la fin de l'écriture. */
  private inflight = new Map<string, string[]>();
  private timers = new Map<string, number>();
  private ready = false;

  override onload(): void {
    this.restore();
    void this.snapshotAll();
    // Départ en arrière-plan, fermeture ou retour : les observations en attente sont écrites tout
    // de suite plutôt qu'au bout du délai.
    this.registerDomEvent(document, "visibilitychange", () => void this.flushAll());
    this.registerDomEvent(window, "pagehide", () => void this.flushAll());
    this.registerEvent(this.app.workspace.on("quit", () => void this.flushAll()));
    this.registerEvent(this.app.metadataCache.on("changed", (file, data) => this.onChanged(file, data)));
    this.registerEvent(
      this.app.vault.on("rename", (file: TAbstractFile, oldPath: string) => {
        for (const map of [this.fingerprints, this.pending] as Map<string, unknown>[]) {
          if (map.has(oldPath)) {
            map.set(file.path, map.get(oldPath));
            map.delete(oldPath);
          }
        }
        this.store();
        const timer = this.timers.get(oldPath);
        if (timer !== undefined) {
          window.clearTimeout(timer);
          this.timers.delete(oldPath);
          this.schedule(file.path);
        }
      }),
    );
    this.registerEvent(
      this.app.vault.on("delete", (file) => {
        this.fingerprints.delete(file.path);
        this.pending.delete(file.path);
        this.store();
      }),
    );
    this.addCommand({
      id: "timestamps-flush",
      name: "Écrire maintenant l'historique des modifications en attente",
      callback: () => void this.flushAll(),
    });
    this.addCommand({
      id: "timestamps-normalize",
      name: "Normaliser l'historique des modifications (une date par jour)",
      callback: () => void this.normalizeAll(),
    });
  }

  /**
   * Reprise ciblée et réexécutable : `Modifié le` de chaque fiche suivie devient une date par jour,
   * dans l'ordre. Seule cette clé est réécrite ; une valeur illisible est conservée et signalée.
   */
  async normalizeAll(ask = true): Promise<{ changed: string[]; unreadable: string[] }> {
    const plan: { file: TFile; value: unknown[] }[] = [];
    const unreadable: string[] = [];
    for (const file of this.notes.markdownFiles()) {
      if (!this.tracked(file)) continue;
      const raw = this.notes.frontmatter(file)?.[MODIFIED_KEY];
      if (raw === undefined || raw === null) continue;
      const n = normalizeHistory(raw);
      if (n.unreadable.length) unreadable.push(`${file.path} : ${n.unreadable.map(String).join(", ")}`);
      if (n.changed) plan.push({ file, value: n.value });
    }
    const report = unreadable.length ? `\nValeurs illisibles conservées telles quelles :\n${unreadable.join("\n")}` : "";
    if (plan.length === 0) {
      new Notice(`Historique déjà à une date par jour.${report}`, unreadable.length ? 10000 : 4000);
      return { changed: [], unreadable };
    }
    if (ask && !(await confirm(this.app, "Normaliser l'historique", `${plan.length} fiche(s) : « ${MODIFIED_KEY} » passera à une date par jour, dans l'ordre. Les autres propriétés et le corps ne changent pas.${report}`, "Normaliser"))) {
      return { changed: [], unreadable };
    }
    const changed: string[] = [];
    for (const { file, value } of plan) {
      try {
        await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
          fm[MODIFIED_KEY] = normalizeHistory(fm[MODIFIED_KEY]).value;
        });
        changed.push(file.path);
      } catch (error) {
        console.error("Flat Mind: historique non normalisé", file.path, error);
      }
    }
    new Notice(`Historique normalisé dans ${changed.length} fiche(s).${report}`, 8000);
    return { changed, unreadable };
  }

  override onunload(): void {
    for (const t of this.timers.values()) window.clearTimeout(t);
    this.timers.clear();
    void this.flushAll();
    super.onunload();
  }

  private fingerprint(content: string): string {
    return contentFingerprint(content, parseYaml);
  }

  private tracked(file: TFile): boolean {
    return (
      file.extension === "md" && this.notes.inScope(file.path) && !this.plugin.isTemplate(file.path) && this.notes.isManaged(file)
    );
  }

  /** État de référence au démarrage : aucune écriture. */
  private async snapshotAll(): Promise<void> {
    for (const file of this.notes.markdownFiles()) {
      if (!this.tracked(file) || this.fingerprints.has(file.path)) continue;
      try {
        this.fingerprints.set(file.path, this.fingerprint(await this.app.vault.cachedRead(file)));
      } catch {
        /* fichier illisible : ignoré */
      }
    }
    this.ready = true;
  }

  private onChanged(file: TFile, data: string): void {
    if (!this.tracked(file)) return;
    const next = this.fingerprint(data);
    const previous = this.fingerprints.get(file.path);
    this.fingerprints.set(file.path, next);
    if (previous === undefined || previous === next) return;
    this.observe(file.path, formatDay());
  }

  /** Enregistre une modification observée et programme l'écriture. */
  observe(path: string, timestamp: string): void {
    const list = this.pending.get(path) ?? [];
    list.push(timestamp);
    this.pending.set(path, list);
    this.store();
    this.schedule(path);
  }

  /** Stockage local de l'appareil (par coffre), synchrone : il survit à l'arrêt du processus. */
  private storage(): { load: () => unknown; save: (data: unknown) => void } {
    const app = this.app as typeof this.app & { loadLocalStorage?: (k: string) => unknown; saveLocalStorage?: (k: string, d: unknown) => void };
    if (app.loadLocalStorage && app.saveLocalStorage) {
      return { load: () => app.loadLocalStorage!(STORAGE_KEY), save: (d) => app.saveLocalStorage!(STORAGE_KEY, d) };
    }
    const key = `${STORAGE_KEY}:${this.app.vault.getName()}`;
    return {
      load: () => JSON.parse(window.localStorage.getItem(key) ?? "null"),
      save: (d) => (d === null ? window.localStorage.removeItem(key) : window.localStorage.setItem(key, JSON.stringify(d))),
    };
  }

  private store(): void {
    try {
      const all = new Map<string, string[]>();
      for (const map of [this.inflight, this.pending]) {
        for (const [path, list] of map) all.set(path, [...(all.get(path) ?? []), ...list]);
      }
      this.storage().save(all.size ? Object.fromEntries(all) : null);
    } catch (error) {
      console.error("Flat Mind: historique en attente non conservé", error);
    }
  }

  /** Observations d'une session interrompue avant leur écriture : reprises et écrites. */
  private restore(): void {
    let saved: unknown;
    try {
      saved = this.storage().load();
    } catch {
      return;
    }
    if (!saved || typeof saved !== "object") return;
    for (const [path, list] of Object.entries(saved as Record<string, unknown>)) {
      if (!Array.isArray(list) || !this.notes.fileByPath(path)) continue;
      const days = list.filter((d): d is string => typeof d === "string");
      if (!days.length) continue;
      this.pending.set(path, [...days, ...(this.pending.get(path) ?? [])]);
      this.schedule(path);
    }
    this.store();
  }

  private schedule(path: string): void {
    const existing = this.timers.get(path);
    if (existing !== undefined) window.clearTimeout(existing);
    this.timers.set(
      path,
      window.setTimeout(() => {
        this.timers.delete(path);
        void this.flush(path);
      }, WRITE_DELAY),
    );
  }

  async flushAll(): Promise<void> {
    for (const path of [...this.pending.keys()]) await this.flush(path);
  }

  private async flush(path: string): Promise<void> {
    const observed = this.pending.get(path);
    if (!observed?.length) return;
    const timer = this.timers.get(path);
    if (timer !== undefined) {
      window.clearTimeout(timer);
      this.timers.delete(path);
    }
    this.pending.delete(path);
    const file = this.notes.fileByPath(path);
    if (!file) {
      this.store();
      return;
    }
    // Jours déjà présents (et « Créé le » renseigné) : aucune écriture.
    const cached = this.notes.frontmatter(file);
    const created = cached?.[CREATED_KEY];
    if (cached && created !== undefined && created !== null && created !== "" && historyHasDays(cached[MODIFIED_KEY], observed)) {
      this.store();
      return;
    }
    this.inflight.set(path, observed);
    try {
      await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
        // Reprise : une fiche sans « Créé le » reçoit la date de création du fichier.
        if (fm[CREATED_KEY] === undefined || fm[CREATED_KEY] === null || fm[CREATED_KEY] === "") {
          fm[CREATED_KEY] = formatDay(new Date(file.stat.ctime));
        }
        fm[MODIFIED_KEY] = appendHistory(fm[MODIFIED_KEY], observed);
      });
      // Écrit : retiré du stockage local (les observations arrivées entre-temps y restent).
      this.inflight.delete(path);
      this.store();
    } catch (error) {
      console.error("Flat Mind: historique non écrit", error);
      // Conserver les horodatages pour une prochaine tentative, sans doublon.
      this.inflight.delete(path);
      this.pending.set(path, [...observed, ...(this.pending.get(path) ?? [])]);
      this.store();
    }
  }

  get isReady(): boolean {
    return this.ready;
  }
}
