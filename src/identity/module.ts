import { Notice, TAbstractFile, TFile, normalizePath } from "obsidian";
import { splitBasename } from "../core/links";
import { FeatureModule } from "../core/module";
import { planRename, replaceAlias, updateLinkDisplays } from "./rename";

/**
 * Le titre affiché (`Name`) pilote le nom du fichier `<titre> · <id>.md`.
 * Seul un changement de `Name` observé après le chargement déclenche un renommage :
 * le chargement ne réécrit aucun fichier.
 */
export class IdentityModule extends FeatureModule {
  private names = new Map<string, string | undefined>();
  private busy = new Set<string>();

  override onload(): void {
    for (const file of this.notes.markdownFiles()) this.names.set(file.path, this.nameOf(file));
    this.registerEvent(this.app.metadataCache.on("changed", (file) => this.onChanged(file)));
    this.registerEvent(
      this.app.vault.on("rename", (file: TAbstractFile, oldPath: string) => {
        if (!this.names.has(oldPath)) return;
        this.names.set(file.path, this.names.get(oldPath));
        this.names.delete(oldPath);
      }),
    );
    this.registerEvent(this.app.vault.on("delete", (file) => this.names.delete(file.path)));
    this.addCommand({
      id: "identity-rename-from-name",
      name: "Renommer le fichier d'après Name",
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        if (!file || file.extension !== "md" || !this.notes.inScope(file.path)) return false;
        if (!checking) void this.renameFromName(file);
        return true;
      },
    });
  }

  private nameOf(file: TFile): string | undefined {
    const name = this.notes.frontmatter(file)?.Name;
    if (typeof name === "string") return name;
    if (typeof name === "number") return String(name);
    return undefined;
  }

  private onChanged(file: TFile): void {
    if (file.extension !== "md" || !this.notes.inScope(file.path) || this.plugin.isTemplate(file.path)) return;
    const known = this.names.has(file.path);
    const previous = this.names.get(file.path);
    const current = this.nameOf(file);
    this.names.set(file.path, current);
    if (!known || this.busy.has(file.path)) return;
    if (current === undefined || current === previous) return;
    void this.applyName(file, previous ?? splitBasename(file.basename).title, current);
  }

  /**
   * Applique un nouveau `Name`, puis la dernière valeur saisie pendant l'opération : des éditions
   * successives aboutissent toujours à la dernière valeur valide, pour le fichier comme pour
   * l'alias de titre. Les éditions déjà traitées ne relancent rien.
   */
  async applyName(file: TFile, oldTitle: string, newName: string, depth = 0): Promise<void> {
    const applied = await this.applyOnce(file, oldTitle, newName);
    if (applied === null || depth >= 5) return;
    const latest = this.nameOf(file);
    if (latest === undefined || latest.trim() === applied) return;
    this.names.set(file.path, latest);
    await this.applyName(file, applied, latest, depth + 1);
  }

  /** Renomme d'après `Name` la note active (reprise après un échec). */
  async renameFromName(file: TFile): Promise<void> {
    const name = this.nameOf(file);
    if (name === undefined) {
      new Notice("Cette note n'a pas de Name.");
      return;
    }
    this.names.set(file.path, name);
    await this.applyName(file, splitBasename(file.basename).title, name);
  }

  /**
   * Une passe de renommage. Renvoie le titre désormais en vigueur (nouveau titre, ou ancien après un
   * refus), ou null après un échec d'écriture.
   */
  private async applyOnce(file: TFile, oldTitle: string, newName: string): Promise<string | null> {
    // Une note garde son identifiant : `id`, sinon le suffixe déjà présent dans son nom de fichier.
    const existing = this.notes.existingId(file);
    const assignId = this.notes.noteId(file) === null;
    const id = existing ?? this.notes.nextId();
    const plan = planRename(newName, id, file.basename);
    if (plan.kind === "invalid") {
      new Notice(`Renommage impossible : ${plan.reason}`);
      await this.revert(file, oldTitle, newName);
      return oldTitle;
    }
    const title = newName.trim();
    const folder = file.parent && file.parent.path !== "/" ? file.parent.path + "/" : "";
    const newPath = plan.kind === "rename" ? normalizePath(`${folder}${plan.basename}.md`) : file.path;
    if (plan.kind === "rename") {
      const clash = this.notes
        .markdownFiles()
        .find((f) => f !== file && f.path.toLowerCase() === newPath.toLowerCase());
      if (clash || (this.app.vault.getAbstractFileByPath(newPath) && newPath !== file.path)) {
        new Notice(`Renommage impossible : « ${newPath} » existe déjà.`);
        await this.revert(file, oldTitle, newName);
        return oldTitle;
      }
    }
    const sources = Object.entries(this.app.metadataCache.resolvedLinks)
      // Libellés mis à jour dans le périmètre seulement ; Obsidian suit le chemin des liens partout.
      .filter(([source, links]) => source !== file.path && links[file.path] && this.notes.inScope(source))
      .map(([source]) => source);

    const startPath = file.path;
    this.busy.add(startPath);
    this.busy.add(newPath);
    try {
      await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
        if (assignId) fm.id = id;
        fm.aliases = replaceAlias(fm.aliases, oldTitle, title);
      });
      if (plan.kind === "rename") await this.app.fileManager.renameFile(file, newPath);
    } catch (error) {
      console.error(error);
      // L'état réel : le fichier garde son nom ; un prochain changement de la note relance.
      this.names.set(file.path, oldTitle);
      new Notice(
        `Renommage en « ${title} » impossible : le fichier reste « ${file.name} » et Name vaut « ${title} ». ` +
          `Commande « Renommer le fichier d'après Name » pour réessayer.`,
        10000,
      );
      return null;
    } finally {
      this.busy.delete(startPath);
      this.busy.delete(newPath);
    }

    // Texte affiché des liens de frontmatter qui pointent vers la note.
    for (const sourcePath of sources) {
      const source = this.notes.fileByPath(sourcePath);
      if (!source) continue;
      const isTarget = (linkpath: string) =>
        this.app.metadataCache.getFirstLinkpathDest(linkpath, source.path)?.path === file.path;
      try {
        const content = await this.app.vault.read(source);
        if (!content.includes(`|${oldTitle}]]`)) continue;
        await this.app.fileManager.processFrontMatter(source, (fm: Record<string, unknown>) => {
          for (const [key, value] of Object.entries(fm)) {
            const next = updateLinkDisplays(value, isTarget, oldTitle, title);
            if (next !== value) fm[key] = next;
          }
        });
      } catch (error) {
        console.error(error);
      }
    }
    return title;
  }

  /** Rétablit l'ancien titre, sauf si Name a déjà changé de nouveau (la dernière édition prime). */
  private async revert(file: TFile, oldTitle: string, refused: unknown): Promise<void> {
    this.names.set(file.path, oldTitle);
    try {
      await this.app.fileManager.processFrontMatter(file, (fm: Record<string, unknown>) => {
        if (fm.Name === refused) fm.Name = oldTitle;
      });
    } catch (error) {
      console.error(error);
    }
  }
}
