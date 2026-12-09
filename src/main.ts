import { Notice, Plugin, TFile } from "obsidian";
import { buildLabel } from "./build-info";
import { resetLanguage } from "./core/i18n";
import { DecorationService } from "./core/decorations";
import { registerPerfCommands } from "./core/perf-commands";
import type { FeatureModule, ModuleId } from "./core/module";
import { NoteService } from "./core/notes";
import { ReferenceService } from "./core/references";
import { ExplorerModule } from "./explorer/module";
import { IdentityModule } from "./identity/module";
import { JournalModule } from "./journal/module";
import { PresentationModule } from "./presentation/module";
import { FlatMindSettings, MODULES, mergeSettings } from "./settings";
import { FlatMindSettingTab } from "./settings-tab";
import { TimestampsModule } from "./timestamps/module";
import { TypesModule } from "./types/module";

type ModuleMap = {
  explorer: ExplorerModule;
  identity: IdentityModule;
  types: TypesModule;
  presentation: PresentationModule;
  timestamps: TimestampsModule;
  journal: JournalModule;
};

export default class FlatMindPlugin extends Plugin {
  override settings!: FlatMindSettings;
  notes!: NoteService;
  decorations!: DecorationService;
  references!: ReferenceService;
  /** Nettoyages de liens en attente lus au démarrage ; conservés dans data.json avec les réglages. */
  storedCleanups: unknown[] = [];
  private active = new Map<ModuleId, FeatureModule>();

  override async onload(): Promise<void> {
    resetLanguage();
    const data = await this.loadData();
    this.settings = mergeSettings(data);
    this.storedCleanups = Array.isArray(data?.pendingCleanups) ? data.pendingCleanups : [];
    this.notes = new NoteService(this.app, () => this.settings.rootFolder);
    this.decorations = this.addChild(new DecorationService(this));
    this.references = this.addChild(new ReferenceService(this));
    this.addCommand({
      id: "note-delete",
      name: "Supprimer la note active…",
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        if (!file || file.extension !== "md" || !this.notes.inScope(file.path)) return false;
        if (!checking) void this.references.deleteWithConfirmation(file);
        return true;
      },
    });
    this.addCommand({
      id: "build-info",
      name: "Afficher la version du build",
      callback: () => new Notice(`Flat Mind ${buildLabel()}`, 8000),
    });
    this.addCommand({
      id: "references-retry",
      name: "Relancer le nettoyage des liens vers les notes supprimées",
      callback: () => void this.references.retry(),
    });
    registerPerfCommands(this);
    this.addSettingTab(new FlatMindSettingTab(this.app, this));
    console.info(`Flat Mind ${buildLabel()}`);
    this.app.workspace.onLayoutReady(() => {
      for (const info of MODULES) {
        if (this.settings.modules[info.id] && this.dependenciesMet(info.id)) this.startModule(info.id);
      }
    });
  }

  override onunload(): void {
    this.active.clear();
  }

  async saveSettings(): Promise<void> {
    await this.saveData({ ...this.settings, pendingCleanups: this.references?.pendingList ?? this.storedCleanups });
  }

  isEnabled(id: ModuleId): boolean {
    return this.active.has(id);
  }

  module<K extends ModuleId>(id: K): ModuleMap[K] | undefined {
    return this.active.get(id) as ModuleMap[K] | undefined;
  }

  /** Active ou désactive un module et ses dépendances, puis enregistre le réglage. */
  async setModuleEnabled(id: ModuleId, enabled: boolean): Promise<void> {
    if (enabled) {
      const info = MODULES.find((m) => m.id === id);
      for (const dep of info?.requires ?? []) {
        if (!this.settings.modules[dep]) await this.setModuleEnabled(dep, true);
      }
      this.settings.modules[id] = true;
      if (!this.active.has(id)) this.startModule(id);
    } else {
      for (const dependent of MODULES.filter((m) => m.requires?.includes(id))) {
        if (this.settings.modules[dependent.id]) await this.setModuleEnabled(dependent.id, false);
      }
      this.settings.modules[id] = false;
      this.stopModule(id);
    }
    await this.saveSettings();
  }

  /** Relance un module actif (après un changement de réglage). */
  restartModule(id: ModuleId): void {
    if (!this.active.has(id)) return;
    this.stopModule(id);
    this.startModule(id);
  }

  private dependenciesMet(id: ModuleId): boolean {
    const info = MODULES.find((m) => m.id === id);
    return (info?.requires ?? []).every((dep) => this.settings.modules[dep]);
  }

  private startModule(id: ModuleId): void {
    if (this.active.has(id)) return;
    let module: FeatureModule;
    switch (id) {
      case "explorer":
        module = new ExplorerModule(this);
        break;
      case "identity":
        module = new IdentityModule(this);
        break;
      case "types":
        module = new TypesModule(this);
        break;
      case "presentation":
        module = new PresentationModule(this);
        break;
      case "timestamps":
        module = new TimestampsModule(this);
        break;
      case "journal":
        module = new JournalModule(this);
        break;
    }
    try {
      this.active.set(id, module);
      this.addChild(module);
      // Les champs relation viennent du module Types : index des liens à refaire.
      this.references?.rebuild();
    } catch (error) {
      this.active.delete(id);
      console.error(`Flat Mind: impossible d'activer ${id}`, error);
      new Notice(`Flat Mind : impossible d'activer le module ${id}.`);
    }
  }

  private stopModule(id: ModuleId): void {
    const module = this.active.get(id);
    if (!module) return;
    this.active.delete(id);
    this.removeChild(module);
    this.references?.rebuild();
  }

  /** Ouvre une note dans l'onglet actif (ou un nouvel onglet). */
  async openFile(file: TFile, newLeaf = false): Promise<void> {
    await this.app.workspace.getLeaf(newLeaf ? "tab" : false).openFile(file);
  }

  /** Vrai si le chemin est dans le dossier des templates (relatif au dossier Flat Mind). */
  isTemplate(path: string): boolean {
    if (this.settings.templatesFolder.trim()) {
      const folder = this.notes.scopedPath(this.settings.templatesFolder);
      if (path === folder || path.startsWith(folder + "/")) return true;
    }
    const t = this.settings.journal.templates;
    return [t.day, t.week, t.month, t.year].some((p) => {
      if (!p.trim()) return false;
      const full = this.notes.scopedPath(p);
      return path === full || path === `${full}.md`;
    });
  }

  /** Relance les modules actifs après un changement de périmètre. */
  restartAll(): void {
    for (const id of [...this.active.keys()]) this.restartModule(id);
  }
}
