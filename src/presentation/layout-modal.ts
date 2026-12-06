import { App, Modal, Notice, Setting, TFile } from "obsidian";
import type { ResolvedType } from "../types/model";
import { iconButton } from "./controls";
import { HeaderEntry, availableHeaderKeys, headerEntries } from "./header";

/** Choix et ordre des clés de l'en-tête d'un type ; écrit `Header` dans la note de type. */
export class LayoutModal extends Modal {
  private items: HeaderEntry[];
  private listEl!: HTMLElement;
  private availableEl!: HTMLElement;

  constructor(
    app: App,
    private typeFile: TFile,
    private type: ResolvedType,
    private typeName: string,
  ) {
    super(app);
    this.items = headerEntries(type);
  }

  override onOpen(): void {
    this.titleEl.setText(`En-tête · ${this.typeName}`);
    if (this.type.headerOwner && this.type.headerOwner.path !== this.typeFile.path) {
      this.contentEl.createEl("p", {
        cls: "setting-item-description",
        text: `En-tête actuellement hérité de « ${this.type.headerOwner.name} ». L'enregistrer ici crée un en-tête propre à ce type.`,
      });
    }
    this.contentEl.createEl("h4", { text: "Affichés, dans l'ordre" });
    this.listEl = this.contentEl.createDiv({ cls: "flat-mind-layout-list" });
    this.contentEl.createEl("h4", { text: "Disponibles" });
    this.availableEl = this.contentEl.createDiv({ cls: "flat-mind-layout-list" });
    new Setting(this.contentEl).addButton((b) => b.setButtonText("Enregistrer").setCta().onClick(() => void this.save()));
    this.refresh();
  }

  private refresh(): void {
    this.listEl.empty();
    this.items.forEach((item, index) => {
      const row = this.listEl.createDiv({ cls: "flat-mind-layout-row" });
      row.createSpan({ cls: "flat-mind-layout-label", text: item.label });
      iconButton(row, "arrow-up", "Monter", () => this.move(index, -1));
      iconButton(row, "arrow-down", "Descendre", () => this.move(index, 1));
      iconButton(row, "x", "Retirer", () => {
        this.items.splice(index, 1);
        this.refresh();
      });
    });
    if (this.items.length === 0) this.listEl.createDiv({ cls: "flat-mind-empty", text: "Aucune clé : pas d'en-tête." });
    this.availableEl.empty();
    for (const a of availableHeaderKeys(this.type)) {
      if (this.items.some((i) => i.key === a.key)) continue;
      const row = this.availableEl.createDiv({ cls: "flat-mind-layout-row" });
      row.createSpan({ cls: "flat-mind-layout-label", text: a.label });
      iconButton(row, "plus", "Afficher", () => {
        this.items.push(a);
        this.refresh();
      });
    }
  }

  private move(index: number, delta: number): void {
    const target = index + delta;
    if (target < 0 || target >= this.items.length) return;
    const [item] = this.items.splice(index, 1);
    this.items.splice(target, 0, item);
    this.refresh();
  }

  private async save(): Promise<void> {
    try {
      await this.app.fileManager.processFrontMatter(this.typeFile, (fm: Record<string, unknown>) => {
        fm.Header = this.items.map((i) => i.key);
      });
      this.close();
    } catch (error) {
      console.error(error);
      new Notice("Enregistrement de l'en-tête impossible.");
    }
  }
}
