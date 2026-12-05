import { App, Modal, Notice, Setting, TFile } from "obsidian";
import type { ResolvedType } from "../types/model";
import { iconButton } from "./controls";
import { availableTokens } from "./header";

interface Item {
  id: string;
  token: string;
  label: string;
  format: "inline" | "list";
}

function blockId(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c?.randomUUID) return `block_${c.randomUUID()}`;
  return `block_${Math.random().toString(16).slice(2)}${Date.now().toString(16)}`;
}

/** Choix et ordre des champs de l'en-tête d'un type ; écrit `Layout.Header` (Footer conservé). */
export class LayoutModal extends Modal {
  private items: Item[];
  private listEl!: HTMLElement;
  private availableEl!: HTMLElement;

  constructor(
    app: App,
    private typeFile: TFile,
    private type: ResolvedType,
    private typeName: string,
  ) {
    super(app);
    const available = availableTokens(type);
    const source = type.layout?.header ?? [];
    this.items = source
      .map((i) => {
        const a = available.find((x) => x.token === i.token);
        return { id: i.id, token: i.token, label: a?.label ?? `${i.token} (inconnu)`, format: i.format };
      });
  }

  override onOpen(): void {
    this.titleEl.setText(`En-tête · ${this.typeName}`);
    if (this.type.layoutOwner && this.type.layoutOwner.path !== this.typeFile.path) {
      this.contentEl.createEl("p", {
        cls: "setting-item-description",
        text: `Disposition actuellement héritée de « ${this.type.layoutOwner.name} ». L'enregistrer ici crée une disposition propre à ce type.`,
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
      const format = row.createEl("select");
      for (const f of ["inline", "list"] as const) format.createEl("option", { value: f, text: f === "inline" ? "en ligne" : "liste" });
      format.value = item.format;
      format.addEventListener("change", () => (item.format = format.value as Item["format"]));
      iconButton(row, "arrow-up", "Monter", () => this.move(index, -1));
      iconButton(row, "arrow-down", "Descendre", () => this.move(index, 1));
      iconButton(row, "x", "Masquer", () => {
        this.items.splice(index, 1);
        this.refresh();
      });
    });
    if (this.items.length === 0) this.listEl.createDiv({ cls: "flat-mind-empty", text: "Aucun champ : pas d'en-tête." });
    this.availableEl.empty();
    for (const a of availableTokens(this.type)) {
      if (this.items.some((i) => i.token === a.token)) continue;
      const row = this.availableEl.createDiv({ cls: "flat-mind-layout-row" });
      row.createSpan({ cls: "flat-mind-layout-label", text: a.label });
      iconButton(row, "plus", "Afficher", () => {
        this.items.push({ id: blockId(), token: a.token, label: a.label, format: "inline" });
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
        const current = fm.Layout && typeof fm.Layout === "object" && !Array.isArray(fm.Layout) ? (fm.Layout as Record<string, unknown>) : {};
        fm.Layout = {
          ...current,
          Version: current.Version ?? 3,
          Header: this.items.map((i) => ({ id: i.id, Kind: "prop", Token: i.token, Format: i.format })),
          Footer: current.Footer ?? [],
        };
      });
      this.close();
    } catch (error) {
      console.error(error);
      new Notice("Enregistrement de la disposition impossible.");
    }
  }
}
