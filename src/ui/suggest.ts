import { App, FuzzyMatch, FuzzySuggestModal, Modal, Setting, TFile } from "obsidian";
import type { NoteService } from "../core/notes";
import { perf } from "../core/perf";

/** Choix d'une note par son titre (Name), son nom de fichier ou ses alias. */
/** Ligne de suggestion : titre, alias et chemin (qui distingue les homonymes). */
function renderNote(notes: NoteService, file: TFile, el: HTMLElement): void {
  el.createDiv({ text: notes.displayName(file) });
  const aliases = notes.aliases(file);
  if (aliases.length) el.createDiv({ cls: "flat-mind-suggest-aliases", text: `Alias : ${aliases.join(", ")}` });
  el.createDiv({ cls: "flat-mind-suggest-path", text: file.path });
}

export class NoteSuggestModal extends FuzzySuggestModal<TFile> {
  constructor(
    app: App,
    private notes: NoteService,
    private candidates: TFile[],
    private onChoose: (file: TFile) => void,
    placeholder = "Choisir une note…",
  ) {
    super(app);
    this.setPlaceholder(placeholder);
  }

  getItems(): TFile[] {
    return this.candidates;
  }

  /** Recherche par titre affiché, nom de fichier et alias. */
  getItemText(file: TFile): string {
    return this.notes.searchText(file);
  }

  override getSuggestions(query: string): FuzzyMatch<TFile>[] {
    return perf.time("Sélecteur : recherche (calcul)", () => super.getSuggestions(query));
  }

  override renderSuggestion(match: FuzzyMatch<TFile>, el: HTMLElement): void {
    renderNote(this.notes, match.item, el);
  }

  onChooseItem(file: TFile): void {
    this.onChoose(file);
  }
}

/** Suggestion de création : le texte saisi devient le titre d'une nouvelle fiche. */
export interface CreateChoice {
  create: string;
}

const isCreate = (item: TFile | CreateChoice): item is CreateChoice => !(item instanceof TFile) && typeof (item as CreateChoice).create === "string";

/**
 * Choix d'une note, ou création d'une fiche : sans recherche, « Créer une fiche… » est en tête de
 * liste (titre à saisir dans la fenêtre de création) ; avec une recherche, « Créer « … » » suit
 * les résultats et reprend le texte saisi.
 */
export class NoteOrCreateSuggestModal extends FuzzySuggestModal<TFile | CreateChoice> {
  constructor(
    app: App,
    private notes: NoteService,
    private candidates: TFile[],
    private onChoose: (item: TFile | CreateChoice) => void,
    placeholder = "Choisir ou créer une note…",
  ) {
    super(app);
    this.setPlaceholder(placeholder);
    this.setInstructions([
      { command: "↑↓", purpose: "parcourir" },
      { command: "↵", purpose: "choisir, ou créer une fiche (ligne Créer)" },
      { command: "échap", purpose: "annuler" },
    ]);
  }

  getItems(): (TFile | CreateChoice)[] {
    return this.candidates;
  }

  getItemText(item: TFile | CreateChoice): string {
    if (isCreate(item)) return item.create;
    return this.notes.searchText(item);
  }

  override getSuggestions(query: string): FuzzyMatch<TFile | CreateChoice>[] {
    const results = perf.time("Sélecteur : recherche (calcul)", () => super.getSuggestions(query));
    const text = query.trim();
    if (text) results.push({ item: { create: text }, match: { score: 0, matches: [] } });
    else results.unshift({ item: { create: "" }, match: { score: 0, matches: [] } });
    return results;
  }

  override renderSuggestion(match: FuzzyMatch<TFile | CreateChoice>, el: HTMLElement): void {
    const item = match.item;
    if (isCreate(item)) {
      el.addClass("flat-mind-suggest-create");
      el.createDiv({ text: item.create ? `Créer « ${item.create} »…` : "Créer une fiche…" });
      el.createDiv({ cls: "flat-mind-suggest-path", text: item.create ? "Nouvelle fiche" : "Nouvelle fiche, titre à saisir" });
      return;
    }
    renderNote(this.notes, item, el);
  }

  onChooseItem(item: TFile | CreateChoice): void {
    this.onChoose(item);
  }
}

/** Comme chooseNote, avec la création proposée : renvoie la note choisie, le texte à créer, ou null. */
export function chooseOrCreateNote(app: App, notes: NoteService, candidates: TFile[], placeholder?: string): Promise<TFile | CreateChoice | null> {
  return new Promise((resolve) => {
    let chosen: TFile | CreateChoice | null = null;
    const modal = new NoteOrCreateSuggestModal(app, notes, candidates, (item) => (chosen = item), placeholder);
    const close = modal.onClose.bind(modal);
    modal.onClose = () => {
      close();
      setTimeout(() => resolve(chosen), 0);
    };
    modal.open();
  });
}

export function chooseNote(app: App, notes: NoteService, candidates: TFile[], placeholder?: string): Promise<TFile | null> {
  return new Promise((resolve) => {
    let chosen: TFile | null = null;
    const modal = new NoteSuggestModal(app, notes, candidates, (f) => (chosen = f), placeholder);
    const close = modal.onClose.bind(modal);
    modal.onClose = () => {
      close();
      // onChooseItem est appelé après onClose : laisser passer un tour.
      setTimeout(() => resolve(chosen), 0);
    };
    modal.open();
  });
}

/** Demande de confirmation simple. */
export function confirm(app: App, title: string, message: string, cta = "Confirmer"): Promise<boolean> {
  return new Promise((resolve) => {
    const modal = new Modal(app);
    let result = false;
    modal.titleEl.setText(title);
    message.split("\n").forEach((line) => modal.contentEl.createEl("p", { text: line }));
    new Setting(modal.contentEl)
      .addButton((b) =>
        b
          .setButtonText(cta)
          .setCta()
          .onClick(() => {
            result = true;
            modal.close();
          }),
      )
      .addButton((b) => b.setButtonText("Annuler").onClick(() => modal.close()));
    modal.onClose = () => resolve(result);
    modal.open();
  });
}

/** Saisie d'un texte. */
export function prompt(app: App, title: string, initial = "", cta = "Valider"): Promise<string | null> {
  return new Promise((resolve) => {
    const modal = new Modal(app);
    let result: string | null = null;
    let value = initial;
    modal.titleEl.setText(title);
    const submit = () => {
      result = value;
      modal.close();
    };
    new Setting(modal.contentEl).addText((t) => {
      t.setValue(initial).onChange((v) => (value = v));
      t.inputEl.addEventListener("keydown", (e) => {
        if (e.key === "Enter") submit();
      });
      setTimeout(() => t.inputEl.focus(), 0);
    });
    new Setting(modal.contentEl).addButton((b) => b.setButtonText(cta).setCta().onClick(submit));
    modal.onClose = () => resolve(result);
    modal.open();
  });
}
