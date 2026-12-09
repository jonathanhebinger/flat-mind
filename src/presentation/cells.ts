import { systemLabel } from "../core/i18n";
import { perf } from "../core/perf";
import { Notice, TFile } from "obsidian";
import { dayOf, formatDate, parseDate } from "../core/dates";
import { parseLink, toList } from "../core/links";
import { sortByName } from "../core/notes";
import { rawParents } from "../explorer/hierarchy";
import { ParentService, describeAddParent } from "../explorer/parents";
import { periodFromFrontmatter, periodOf } from "../journal/period";
import { CREATED_KEY, MODIFIED_KEY, historyDays } from "../timestamps/history";
import { CHILDREN_KEY, FieldDef, LayoutFormat } from "../types/model";
import { readValue } from "../types/values";
import { familyOf } from "../types/definitions";
import { activatable } from "../ui/a11y";
import { chooseNote, chooseOrCreateNote } from "../ui/suggest";
import { chip, iconButton, renderValue } from "./controls";
import { valueEditor } from "./inline-edit";
import type { PresentationModule } from "./module";

/** Définition implicite d'une propriété hors type (Name, autres propriétés), pour l'éditer comme un champ. */
export function looseField(key: string, kind: FieldDef["kind"], multiple = false): FieldDef {
  return { key, token: key, name: key, kind, multiple, multiline: false, url: false, options: [], targetRaw: undefined, targetPath: null, inverse: null, ownerPath: "" };
}

const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const empty = (v: unknown) => v === null || v === undefined || v === "" || (Array.isArray(v) && v.length === 0);

/**
 * Cellules de valeur d'une fiche, communes au panneau latéral et à la disposition dans la note :
 * le même champ y a le même contrôle. Chaque écriture ne touche que sa clé.
 */
export class PropertyCells {
  private parentService: ParentService;
  /** Notes de jour du périmètre, par date (calculé à la première date affichée). */
  private dayIndex: Map<string, TFile> | null = null;

  constructor(
    private module: PresentationModule,
    readonly file: TFile,
  ) {
    this.parentService = new ParentService(module.app, module.notes);
  }

  private get app() {
    return this.module.app;
  }

  private get notes() {
    return this.module.notes;
  }

  private get fm(): Record<string, unknown> {
    return this.notes.frontmatter(this.file) ?? {};
  }

  async set(key: string, value: unknown): Promise<boolean> {
    perf.begin("Édition : jusqu'aux bandeaux à jour (affiché)");
    try {
      await this.app.fileManager.processFrontMatter(this.file, (fm: Record<string, unknown>) => {
        fm[key] = value === "" ? null : value;
      });
      return true;
    } catch (error) {
      console.error(error);
      new Notice(`Enregistrement impossible de « ${systemLabel(key)} ».`);
      return false;
    }
  }

  /** Cellule d'un champ du type : relation en étiquettes, sinon valeur éditable sur place. */
  field(cell: HTMLElement, field: FieldDef, format: LayoutFormat = "inline"): void {
    if (field.kind === "relation") this.relation(cell, field, format);
    else this.editable(cell, field, this.fm[field.key], (v) => this.set(field.key, v), format);
  }

  /**
   * Valeur en lecture ; un clic la passe en édition sur place avec le contrôle du champ. Entrée
   * ou ✓ enregistre, Échap ou Annuler rend la valeur enregistrée. Une saisie refusée par la
   * définition du champ s'affiche en erreur dans la ligne et rien n'est écrit.
   */
  editable(cell: HTMLElement, field: FieldDef, stored: unknown, commit: (v: unknown) => Promise<boolean>, format: LayoutFormat = "inline"): void {
    const show = () => {
      cell.empty();
      cell.removeClass("is-editing");
      const read = readValue(field, stored);
      if (read.state === "invalid") cell.createDiv({ cls: "flat-mind-warning", text: `Valeur conservée mais invalide : ${read.reason}.` });
      const display = cell.createDiv({ cls: "flat-mind-prop-display is-clickable", attr: { "aria-label": `Modifier ${field.name}` } });
      this.displayValue(display, field, stored, format);
      activatable(display, "button");
      display.addEventListener("click", (e) => {
        if (!(e.target as HTMLElement).closest("a")) edit();
      });
    };
    /** Fin d'édition : la valeur s'affiche et garde le focus, pour continuer au clavier. */
    const done = () => {
      show();
      cell.querySelector<HTMLElement>(".flat-mind-prop-display")?.focus();
    };
    const edit = () => {
      cell.empty();
      cell.addClass("is-editing");
      const editor = valueEditor(cell, field, stored);
      const error = cell.createDiv({ cls: "flat-mind-prop-error mod-warning" });
      error.toggle(false);
      const actions = cell.createDiv({ cls: "flat-mind-edit-actions" });
      const save = async () => {
        const parsed = editor.read();
        if (!parsed.ok) {
          error.setText(parsed.error);
          error.toggle(true);
          return;
        }
        if (!same(parsed.value, stored) && (await commit(parsed.value))) stored = parsed.value;
        done();
      };
      iconButton(actions, "check", "Enregistrer", save).addClass("flat-mind-edit-save");
      iconButton(actions, "x", "Annuler", done).addClass("flat-mind-edit-cancel");
      editor.el.addEventListener("keydown", (e) => {
        const multiline = (e.target as HTMLElement).tagName === "TEXTAREA";
        if (e.key === "Enter" && (!multiline || e.ctrlKey || e.metaKey)) {
          e.preventDefault();
          void save();
        } else if (e.key === "Escape") {
          e.preventDefault();
          e.stopPropagation();
          done();
        }
      });
      editor.focus();
    };
    show();
  }

  private displayValue(el: HTMLElement, field: FieldDef, value: unknown, format: LayoutFormat): void {
    if (empty(value)) {
      el.createSpan({ cls: "flat-mind-empty", text: "—" });
      return;
    }
    if (field.kind === "text" && field.url && typeof value === "string") {
      el.createEl("a", { cls: "external-link", text: value, attr: { href: value, target: "_blank", rel: "noopener" } });
      return;
    }
    if (field.kind === "text" && field.multiline && typeof value === "string") {
      el.createDiv({ cls: "flat-mind-multiline", text: value });
      return;
    }
    renderValue(this.app, this.notes, el, value, this.file.path, format);
  }

  /** Liens en étiquettes, une par ligne au format liste. */
  private chips(cell: HTMLElement, format: LayoutFormat): HTMLElement {
    return cell.createDiv({ cls: `flat-mind-chips${format === "list" ? " is-list" : ""}` });
  }

  /** Relation : étiquettes ouvrables et retirables, ajout d'une cible compatible ; l'inverse suit. */
  relation(cell: HTMLElement, e: FieldDef, format: LayoutFormat = "inline"): void {
    const sync = this.module.types.relations;
    const file = this.file;
    const chips = this.chips(cell, format);
    for (const { raw, file: target } of sync.values(file, e)) {
      chip(
        chips,
        target ? this.notes.displayName(target) : parseLink(raw)?.display ?? String(raw),
        target ? () => this.module.plugin.openFile(target) : null,
        () => sync.removeTarget(file, e, raw),
        !target,
      );
    }
    if (e.inverse) chips.createSpan({ cls: "flat-mind-hint", text: "⇄" });
    // En fin de liste, y compris vide : choisir une fiche existante ou en créer une.
    const add = iconButton(chips, "plus", `Ajouter ou créer : ${e.name}`, async () => {
      perf.untilPaint("Sélecteur de relation : ouverture (affiché)");
      const existing = new Set(sync.values(file, e).map((v) => v.file?.path));
      const candidates = this.module.types.registry.compatibleNotes(e.targetPath).filter((f) => f !== file && !existing.has(f.path));
      const root = cell.closest<HTMLElement>(".view-content, .flat-mind-decorations") ?? cell;
      const chosen = await chooseOrCreateNote(this.app, this.notes, candidates, e.name);
      // Modale fermée (choix ou annulation) : le focus revient sur le bouton d'ajout de cette
      // relation, même redessiné. Une création ouvre sa propre fenêtre, qui garde le focus.
      if (!chosen || chosen instanceof TFile) {
        window.setTimeout(() => root.querySelector<HTMLElement>(`[data-relation-add="${e.key}"]`)?.focus(), 60);
      }
      if (!chosen) return;
      if (chosen instanceof TFile) {
        await sync.addTarget(file, e, chosen);
        return;
      }
      // Cible absente : création par le parcours habituel, puis ajout à la relation d'origine.
      this.createTarget(e, chosen.create);
    });
    add.addClass("flat-mind-relation-add");
    add.setAttribute("data-relation-add", e.key);
  }

  /** Nouvelle fiche du type cible (ou d'un sous-type), liée à la relation une fois créée. */
  private createTarget(e: FieldDef, name: string): void {
    const types = this.module.types;
    const model = types.registry.current;
    const allowed = e.targetPath && model.isType(e.targetPath)
      ? familyOf(model, e.targetPath).map((p) => this.notes.fileByPath(p)).filter((f): f is TFile => !!f)
      : undefined;
    const target = e.targetPath ? this.notes.fileByPath(e.targetPath) ?? undefined : undefined;
    types.openCreateModal({
      name,
      type: allowed ? target : undefined,
      allowedTypes: allowed,
      open: false,
      onCreated: (created) => types.relations.addTarget(this.file, e, created),
    });
  }

  name(cell: HTMLElement): void {
    this.editable(cell, looseField("Name", "text"), this.fm.Name, (v) => this.set("Name", v));
  }

  /** Type : lien vers la note de type ; `editable` ajoute le choix et le retrait (panneau). */
  type(cell: HTMLElement, editable: boolean): void {
    const fm = this.fm;
    const { type } = this.module.types.registry.typeOf(this.file);
    const typeFile = this.notes.resolve(fm.Type, this.file.path);
    if (!empty(fm.Type)) {
      chip(
        cell,
        type ? type.def.name : typeFile ? this.notes.displayName(typeFile) : String(fm.Type),
        typeFile ? () => this.module.plugin.openFile(typeFile) : null,
        editable ? () => this.set("Type", null) : null,
        !type,
      );
    } else if (!editable) cell.createSpan({ cls: "flat-mind-empty", text: "—" });
    if (!editable) return;
    iconButton(cell, "pencil", "Choisir le type", async () => {
      const chosen = await chooseNote(this.app, this.notes, this.module.types.registry.typeFiles(), "Type de la note");
      if (chosen) await this.set("Type", this.notes.linkTo(chosen, this.file.path));
    });
  }

  parents(cell: HTMLElement, format: LayoutFormat = "inline"): void {
    const file = this.file;
    const notes = this.notes;
    const chips = this.chips(cell, format);
    for (const raw of rawParents(this.fm)) {
      const target = notes.resolve(raw, file.path);
      chip(
        chips,
        target ? notes.displayName(target) : parseLink(raw)?.display ?? String(raw),
        target ? () => this.module.plugin.openFile(target) : null,
        target ? () => this.parentService.removeParent(file, target) : null,
        !target,
      );
    }
    iconButton(cell, "plus", "Ajouter un parent", async () => {
      const h = this.parentService.build();
      const current = new Set(h.parentsOf(file.path));
      const candidates = notes.markdownFiles().filter((f) => f !== file && !current.has(f.path) && !h.isSelfOrDescendant(f.path, file.path));
      const parent = await chooseNote(this.app, notes, candidates, "Nouveau parent");
      if (!parent) return;
      const result = await this.parentService.addParent(file, parent, h);
      new Notice(describeAddParent(result, notes.displayName(file), notes.displayName(parent)));
    });
  }

  /** Enfants : notes dont `Parents` cite la fiche, calculées à l'affichage, jamais écrites. */
  childFiles(): TFile[] {
    const files = this.parentService
      .build()
      .childrenOf(this.file.path)
      .map((p) => this.notes.fileByPath(p))
      .filter((f): f is TFile => !!f);
    return sortByName(files, (f) => this.notes.displayName(f));
  }

  children(cell: HTMLElement, format: LayoutFormat = "inline"): void {
    const files = this.childFiles();
    if (files.length === 0) {
      cell.createSpan({ cls: "flat-mind-empty", text: "—" });
      return;
    }
    const chips = this.chips(cell, format);
    chips.addClass("flat-mind-children");
    for (const f of files) chip(chips, this.notes.displayName(f), () => this.module.plugin.openFile(f), null);
  }

  created(cell: HTMLElement): void {
    const v = this.fm[CREATED_KEY];
    if (empty(v)) cell.createSpan({ cls: "flat-mind-readonly", text: "—" });
    else this.dateValue(cell, v);
  }

  /**
   * Dernière modification et nombre de jours ; `detailed` déplie l'historique, une date par jour
   * (d'anciennes entrées en double s'affichent une fois). Une valeur illisible reste affichée telle quelle.
   */
  modified(cell: HTMLElement, detailed: boolean): void {
    const raw = this.fm[MODIFIED_KEY];
    const days = historyDays(raw);
    const unreadable = toList(raw).filter((v) => dayOf(v) === null);
    if (days.length === 0 && unreadable.length === 0) {
      cell.createSpan({ cls: "flat-mind-readonly", text: "—" });
      return;
    }
    const last = days.length ? days[days.length - 1] : unreadable[unreadable.length - 1];
    if (!detailed) {
      this.dateValue(cell, last);
      return;
    }
    const details = cell.createEl("details");
    const summary = details.createEl("summary");
    this.dateValue(summary, last);
    summary.appendText(` (${days.length})`);
    const ul = details.createEl("ul", { cls: "flat-mind-value-list" });
    for (const d of [...days].reverse()) this.dateValue(ul.createEl("li"), d);
    for (const u of unreadable) ul.createEl("li", { cls: "mod-warning", text: `${String(u)} (illisible)` });
  }

  /** Notes de jour, retrouvées par leur période et leur date (pas par leur titre). */
  private dayNotes(): Map<string, TFile> {
    if (!this.dayIndex) {
      this.dayIndex = new Map();
      for (const f of this.notes.markdownFiles()) {
        const p = periodFromFrontmatter(this.notes.frontmatter(f));
        if (p?.kind !== "day") continue;
        const key = formatDate(p.start);
        if (!this.dayIndex.has(key)) this.dayIndex.set(key, f);
      }
    }
    return this.dayIndex;
  }

  /**
   * Date de l'historique : lien vers la note du jour si elle existe (Journal actif ou non). Sinon
   * la date reste lisible ; avec le Journal actif, un bouton explicite ouvre ou crée cette journée.
   * Rien n'est créé à l'affichage.
   */
  private dateValue(parent: HTMLElement, value: unknown): void {
    const day = dayOf(value);
    if (!day) {
      parent.createSpan({ cls: "flat-mind-readonly", text: String(value) });
      return;
    }
    const note = this.dayNotes().get(day);
    if (note) {
      const a = activatable(parent.createEl("a", { cls: "internal-link flat-mind-date-link", text: day, attr: { "aria-label": `Ouvrir le journal du ${day}` } }), "link");
      a.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        void this.module.plugin.openFile(note, e.ctrlKey || e.metaKey);
      });
      return;
    }
    parent.createSpan({ cls: "flat-mind-readonly", text: day });
    const journal = this.module.plugin.isEnabled("journal") ? this.module.plugin.module("journal") : undefined;
    const date = parseDate(day);
    if (journal && date) {
      iconButton(parent, "calendar-plus", `Ouvrir ou créer le journal du ${day}`, () => journal.open(periodOf("day", date))).addClass("flat-mind-date-create");
    }
  }

  /** Cellule d'une clé de disposition : clé de base, propriété dérivée ou champ du type. */
  layoutCell(cell: HTMLElement, key: string, format: LayoutFormat, field: FieldDef | undefined): void {
    if (field) return this.field(cell, field, format);
    if (key === "Name") return this.name(cell);
    if (key === "Type") return this.type(cell, false);
    if (key === "Parents") return this.parents(cell, format);
    if (key === CHILDREN_KEY) return this.children(cell, format);
    if (key === CREATED_KEY) return this.created(cell);
    if (key === MODIFIED_KEY) return this.modified(cell, false);
  }
}
