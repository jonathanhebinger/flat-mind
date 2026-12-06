import { TAbstractFile, TFile, parseYaml } from "obsidian";
import { formatInstant } from "../core/dates";
import { FeatureModule } from "../core/module";
import { CREATED_KEY, MODIFIED_KEY, appendHistory, contentFingerprint } from "./history";

const WRITE_DELAY = 4000;

/**
 * Historique des modifications dans le frontmatter des fiches gérées (`id`, `Type` ou `Période`).
 * Chaque modification de contenu observée (propriétés ou corps) ajoute un instant ISO 8601 UTC
 * à la seconde dans `Modifié le`. L'écriture est différée de quelques secondes pour ne pas gêner la saisie ;
 * les horodatages observés entre-temps sont tous conservés.
 */
export class TimestampsModule extends FeatureModule {
  private fingerprints = new Map<string, string>();
  private pending = new Map<string, string[]>();
  private timers = new Map<string, number>();
  private ready = false;

  override onload(): void {
    void this.snapshotAll();
    this.registerEvent(this.app.metadataCache.on("changed", (file, data) => this.onChanged(file, data)));
    this.registerEvent(
      this.app.vault.on("rename", (file: TAbstractFile, oldPath: string) => {
        for (const map of [this.fingerprints, this.pending] as Map<string, unknown>[]) {
          if (map.has(oldPath)) {
            map.set(file.path, map.get(oldPath));
            map.delete(oldPath);
          }
        }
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
      }),
    );
    this.addCommand({
      id: "timestamps-flush",
      name: "Écrire maintenant l'historique des modifications en attente",
      callback: () => void this.flushAll(),
    });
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
    this.observe(file.path, formatInstant());
  }

  /** Enregistre une modification observée et programme l'écriture. */
  observe(path: string, timestamp: string): void {
    const list = this.pending.get(path) ?? [];
    if (list[list.length - 1] !== timestamp) list.push(timestamp);
    this.pending.set(path, list);
    this.schedule(path);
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
    this.pending.delete(path);
    const file = this.notes.fileByPath(path);
    if (!file) return;
    try {
      await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
        // Reprise : une fiche sans « Créé le » reçoit la date de création du fichier.
        if (fm[CREATED_KEY] === undefined || fm[CREATED_KEY] === null || fm[CREATED_KEY] === "") {
          fm[CREATED_KEY] = formatInstant(new Date(file.stat.ctime));
        }
        fm[MODIFIED_KEY] = appendHistory(fm[MODIFIED_KEY], observed);
      });
    } catch (error) {
      console.error("Flat Mind: historique non écrit", error);
      // Conserver les horodatages pour une prochaine tentative.
      this.pending.set(path, [...observed, ...(this.pending.get(path) ?? [])]);
    }
  }

  get isReady(): boolean {
    return this.ready;
  }
}
