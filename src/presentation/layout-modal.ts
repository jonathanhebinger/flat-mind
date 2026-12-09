import { App, Menu, Modal, Notice, Setting, TFile, setIcon } from "obsidian";
import { activatable } from "../ui/a11y";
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
  /** Après un déplacement : élément à remettre sous le focus, et sur quel contrôle. */
  private focusAfter: { key: string; control: "label" | "up" | "down" } | null = null;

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
      text: "Glisser les éléments pour les ordonner ou les changer de zone. Sans glisser : le nom d'un élément (clic, toucher, Entrée) ou le clic droit ouvre ses actions. Les éléments masqués restent dans le panneau latéral.",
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
      box.setAttribute("aria-label", label);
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
    this.restoreFocus();
  }

  /** Le focus suit l'élément déplacé, dans sa nouvelle zone ou à sa nouvelle place. */
  private restoreFocus(): void {
    const target = this.focusAfter;
    this.focusAfter = null;
    if (!target) return;
    const row = [...this.zonesEl.querySelectorAll<HTMLElement>(".flat-mind-layout-row")].find((r) => r.dataset.key === target.key);
    if (!row) return;
    const step = target.control === "label" ? null : row.querySelector<HTMLButtonElement>(`.flat-mind-layout-${target.control}`);
    (step && !step.disabled ? step : row.querySelector<HTMLElement>(".flat-mind-layout-label"))?.focus();
  }

  /** Actions d'un élément : changer de zone (les deux autres), monter, descendre. */
  private openActions(zone: Zone, index: number, at: { x: number; y: number } | MouseEvent): void {
    const key = this.zones[zone][index].entry.key;
    const menu = new Menu();
    for (const z of ZONES) {
      if (z.zone === zone) continue;
      menu.addItem((i) =>
        i
          .setTitle(`Déplacer vers ${z.label}`)
          .setIcon(z.zone === "hidden" ? "eye-off" : z.zone === "header" ? "panel-top" : "panel-bottom")
          .onClick(() => this.move({ zone, index }, z.zone, this.zones[z.zone].length, { key, control: "label" })),
      );
    }
    menu.addSeparator();
    const count = this.zones[zone].length;
    menu.addItem((i) =>
      i.setTitle("Monter").setIcon("arrow-up").setDisabled(index === 0).onClick(() => this.move({ zone, index }, zone, index - 1, { key, control: "label" })),
    );
    menu.addItem((i) =>
      i
        .setTitle("Descendre")
        .setIcon("arrow-down")
        .setDisabled(index >= count - 1)
        .onClick(() => this.move({ zone, index }, zone, index + 1, { key, control: "label" })),
    );
    if (at instanceof MouseEvent) menu.showAtMouseEvent(at);
    else menu.showAtPosition(at);
  }

  private renderItem(list: HTMLElement, zone: Zone, placed: Placed, index: number): void {
    const { entry } = placed;
    const row = list.createDiv({ cls: "flat-mind-layout-row", attr: { draggable: "true", "data-key": entry.key } });
    setIcon(row.createSpan({ cls: "flat-mind-drag-handle" }), "grip-vertical");
    // Le nom ouvre les actions de l'élément (clic, toucher, Entrée, Espace) ; la zone est donnée par la colonne.
    const zoneLabel = ZONES.find((z) => z.zone === zone)!.label;
    const name = activatable(row.createSpan({ cls: "flat-mind-layout-label", text: entry.label, attr: { "aria-label": `${entry.label} (${zoneLabel}) : actions`, "aria-haspopup": "menu" } }), "button");
    name.addEventListener("click", () => {
      const r = name.getBoundingClientRect();
      this.openActions(zone, index, { x: r.left, y: r.bottom });
    });
    row.addEventListener("contextmenu", (e) => {
      e.preventDefault();
      this.openActions(zone, index, e);
    });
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
    // Sans glisser-déposer (clavier, écran tactile) : monter et descendre dans la zone.
    const count = this.zones[zone].length;
    const step = (control: "up" | "down", icon: string, label: string, to: number) => {
      const btn = row.createEl("button", { cls: `clickable-icon flat-mind-layout-${control}`, attr: { "aria-label": `${label} ${entry.label}` } });
      setIcon(btn, icon);
      if (to < 0 || to >= count) btn.disabled = true;
      else btn.addEventListener("click", () => this.move({ zone, index }, zone, to, { key: entry.key, control }));
    };
    step("up", "arrow-up", "Monter", index - 1);
    step("down", "arrow-down", "Descendre", index + 1);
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
  private move(from: { zone: Zone; index: number }, zone: Zone, index: number, focus?: { key: string; control: "label" | "up" | "down" }): void {
    this.dragged = null;
    if (from.zone === zone && from.index === index) return;
    this.focusAfter = focus ?? null;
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
