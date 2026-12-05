import { Command, Component, IconName, View, WorkspaceLeaf } from "obsidian";
import type FlatMindPlugin from "../main";

export type ModuleId = "explorer" | "identity" | "types" | "presentation" | "timestamps" | "journal";

export interface ModuleInfo {
  id: ModuleId;
  name: string;
  description: string;
  /** Modules qui doivent être actifs pour que celui-ci fonctionne. */
  requires?: ModuleId[];
}

/**
 * Module activable. Tout ce qu'il enregistre (commandes, vues, icônes du ruban, événements,
 * intervalles) est retiré quand il est déchargé, c'est-à-dire à sa désactivation.
 */
export abstract class FeatureModule extends Component {
  private commandIds: string[] = [];
  private viewTypes: string[] = [];

  constructor(readonly plugin: FlatMindPlugin) {
    super();
  }

  get app() {
    return this.plugin.app;
  }

  get notes() {
    return this.plugin.notes;
  }

  protected addCommand(command: Command): Command {
    const id = command.id;
    const added = this.plugin.addCommand(command);
    this.commandIds.push(id);
    return added;
  }

  protected registerView(type: string, factory: (leaf: WorkspaceLeaf) => View): void {
    this.plugin.registerView(type, factory);
    this.viewTypes.push(type);
  }

  protected addRibbonIcon(icon: IconName, title: string, callback: (evt: MouseEvent) => unknown): HTMLElement {
    const el = this.plugin.addRibbonIcon(icon, title, callback);
    this.register(() => el.remove());
    return el;
  }

  override onunload(): void {
    for (const id of this.commandIds) {
      try {
        this.plugin.removeCommand(id);
      } catch {
        // Versions antérieures à 1.7.2 : API interne.
        (this.app as any).commands?.removeCommand?.(`${this.plugin.manifest.id}:${id}`);
      }
    }
    this.commandIds = [];
    for (const type of this.viewTypes) {
      this.app.workspace.detachLeavesOfType(type);
      (this.app as any).viewRegistry?.unregisterView?.(type);
    }
    this.viewTypes = [];
  }
}
