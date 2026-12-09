import { App, Modal, Notice, Setting, TFile, setIcon } from "obsidian";
import { LayoutFormat, ResolvedType, layoutToYaml } from "../types/model";
import { LayoutEntry, Zone, layoutEntries, zoneEntries } from "./layout-view";

interface Placed {
  entry: LayoutEntry;
  format: LayoutFormat;
}

const ZONES: { zone: Zone; label: string; hint: string }[] = [
  { zone: "header", label: "En-tête", hint: "Au-dessus du corps de la note." },
  { zone: "footer", label: "Pied de note", hint: "En dessous du corps de la note." },
  { zone: "hidden", label: "Masqué", hint: "Seulement dans le panneau latéral." },
];

/**
 * Disposition des fiches d'un type : trois zones, En-tête, Pied de note et Masqué. Les éléments
 * se glissent d'une zone à l'autre et se réordonnent ; ceux à plusieurs valeurs s'affichent en
 * ligne ou en liste. Enregistrer écrit `Layout` dans la note de type.
 */
export class LayoutModal extends Modal {
  private zones: Record<Zone, Placed[]>;
  private dragged: { zone: Zone; index: number } | null = null;
  private zonesEl!: HTMLElement;

  constructor(
    app: App,
    private typeFile: TFile,
    private type: ResolvedType,
    private typeName: string,
  ) {
    super(app);
    const header = zoneEntries(type, "header").map(({ format, ...entry }) => ({ entry, format }));
    const footer = zoneEntries(type, "footer").map(({ format, ...entry }) => ({ entry, format }));
    const placed = new Set([...header, ...footer].map((p) => p.entry.key));
    const hidden = layoutEntries(type)
      .filter((e) => !placed.has(e.key))
      .map((entry) => ({ entry, format: "inline" as LayoutFormat }));
    this.zones = { header, footer, hidden };
  }

  override onOpen(): void {
    this.titleEl.setText(`Disposition · ${this.typeName}`);
    this.modalEl.addClass("flat-mind-layout-modal");
    const owner = this.type.layoutOwner;
    if (owner && owner.path !== this.typeFile.path) {
      this.contentEl.createEl("p", {
        cls: "setting-item-description flat-mind-layout-inherited",
        text: `Disposition actuellement héritée de « ${owner.name} ». L'enregistrer ici crée une disposition propre à ce type.`,
      });
    }
    this.contentEl.createEl("p", {
      cls: "setting-item-description",
      text: "Glisser les éléments pour les ordonner ou les changer de zone. Les éléments masqués restent dans le panneau latéral.",
    });
    this.zonesEl = this.contentEl.createDiv({ cls: "flat-mind-layout-zones" });
    new Setting(this.contentEl)
      .addButton((b) => b.setButtonText("Annuler").onClick(() => this.close()))
      .addButton((b) => b.setButtonText("Enregistrer").setCta().onClick(() => void this.save()));
    this.render();
  }

  override onClose(): void {
    this.contentEl.empty();
  }

  /** Disposition en cours d'édition, telle qu'elle serait enregistrée. */
  get draft(): Record<Zone, string[]> {
    return {
      header: this.zones.header.map((p) => p.entry.key),
      footer: this.zones.footer.map((p) => p.entry.key),
      hidden: this.zones.hidden.map((p) => p.entry.key),
    };
  }

  private render(): void {
    this.zonesEl.empty();
    for (const { zone, label, hint } of ZONES) {
      const box = this.zonesEl.createDiv({ cls: "flat-mind-layout-zone", attr: { "data-zone": zone } });
      box.createDiv({ cls: "flat-mind-layout-zone-title", text: label });
      box.createDiv({ cls: "setting-item-description", text: hint });
      const list = box.createDiv({ cls: "flat-mind-layout-list" });
      this.zones[zone].forEach((placed, index) => this.renderItem(list, zone, placed, index));
      if (this.zones[zone].length === 0) list.createDiv({ cls: "flat-mind-empty flat-mind-layout-drop", text: "Déposer ici" });
      // Dépôt dans la zone, hors d'un élément : en fin de zone.
      box.addEventListener("dragover", (e) => {
        if (!this.dragged) return;
        e.preventDefault();
        box.addClass("is-drop-target");
      });
      box.addEventListener("dragleave", () => box.removeClass("is-drop-target"));
      box.addEventListener("drop", (e) => {
        box.removeClass("is-drop-target");
        if (!this.dragged || e.defaultPrevented) return;
        e.preventDefault();
        this.move(this.dragged, zone, this.zones[zone].length);
      });
    }
  }

  private renderItem(list: HTMLElement, zone: Zone, placed: Placed, index: number): void {
    const { entry } = placed;
    const row = list.createDiv({ cls: "flat-mind-layout-row", attr: { draggable: "true", "data-key": entry.key } });
    setIcon(row.createSpan({ cls: "flat-mind-drag-handle" }), "grip-vertical");
    row.createSpan({ cls: "flat-mind-layout-label", text: entry.label });
    if (entry.computed) row.createSpan({ cls: "flat-mind-hint", text: "lecture seule" });
    if (entry.multi && zone !== "hidden") {
      const toggle = row.createEl("button", {
        cls: "flat-mind-layout-format",
        text: placed.format === "list" ? "En liste" : "En ligne",
        attr: { "aria-label": "Plusieurs valeurs : en ligne ou une par ligne" },
      });
      toggle.addEventListener("click", () => {
        placed.format = placed.format === "list" ? "inline" : "list";
        this.render();
      });
    }
    // Sans glisser-déposer (écran tactile) : monter, descendre, et choisir la zone dans un menu.
    const count = this.zones[zone].length;
    const step = (cls: string, icon: string, label: string, to: number) => {
      const btn = row.createEl("button", { cls: `clickable-icon ${cls}`, attr: { "aria-label": label } });
      setIcon(btn, icon);
      if (to < 0 || to >= count) btn.disabled = true;
      else btn.addEventListener("click", () => this.move({ zone, index }, zone, to));
    };
    step("flat-mind-layout-up", "arrow-up", "Monter", index - 1);
    step("flat-mind-layout-down", "arrow-down", "Descendre", index + 1);
    const select = row.createEl("select", { cls: "dropdown flat-mind-layout-move", attr: { "aria-label": "Zone" } });
    for (const z of ZONES) {
      const o = select.createEl("option", { text: z.label });
      o.value = z.zone;
    }
    select.value = zone;
    select.addEventListener("change", () => this.move({ zone, index }, select.value as Zone, this.zones[select.value as Zone].length));
    row.addEventListener("dragstart", (e) => {
      this.dragged = { zone, index };
      e.dataTransfer?.setData("text/plain", entry.key);
      if (e.dataTransfer) e.dataTransfer.effectAllowed = "move";
      row.addClass("is-dragging");
    });
    row.addEventListener("dragend", () => {
      this.dragged = null;
      row.removeClass("is-dragging");
    });
    row.addEventListener("dragover", (e) => {
      if (!this.dragged) return;
      e.preventDefault();
      row.addClass("is-drop-target");
    });
    row.addEventListener("dragleave", () => row.removeClass("is-drop-target"));
    row.addEventListener("drop", (e) => {
      row.removeClass("is-drop-target");
      if (!this.dragged) return;
      e.preventDefault();
      this.move(this.dragged, zone, index);
    });
  }

  /**
   * Place l'élément `from` dans `zone` à la place `index`. Dans une même zone, vers le bas il
   * passe après la cible, vers le haut avant ; d'une autre zone, avant la cible.
   */
  private move(from: { zone: Zone; index: number }, zone: Zone, index: number): void {
    this.dragged = null;
    if (from.zone === zone && from.index === index) return;
    const [item] = this.zones[from.zone].splice(from.index, 1);
    if (!item) return;
    const target = this.zones[zone];
    target.splice(Math.min(index, target.length), 0, item);
    this.render();
  }

  private async save(): Promise<void> {
    const keep = (zone: "header" | "footer") => this.zones[zone].map((p) => ({ key: p.entry.key, format: p.entry.multi ? p.format : ("inline" as LayoutFormat) }));
    try {
      await this.app.fileManager.processFrontMatter(this.typeFile, (fm: Record<string, unknown>) => {
        fm.Layout = layoutToYaml({ header: keep("header"), footer: keep("footer") });
      });
      this.close();
    } catch (error) {
      console.error(error);
      new Notice("Enregistrement de la disposition impossible.");
    }
  }
}
