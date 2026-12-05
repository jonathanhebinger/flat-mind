import { App, FuzzyMatch, FuzzySuggestModal, Modal, Setting, TFile } from "obsidian";
import type { NoteService } from "../core/notes";

/** Choix d'une note par son titre (Name), son nom de fichier ou ses alias. */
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

  getItemText(file: TFile): string {
    const name = this.notes.displayName(file);
    return name === file.basename ? name : `${name} (${file.basename})`;
  }

  override renderSuggestion(match: FuzzyMatch<TFile>, el: HTMLElement): void {
    el.createDiv({ text: this.notes.displayName(match.item) });
    el.createDiv({ cls: "flat-mind-suggest-path", text: match.item.path });
  }

  onChooseItem(file: TFile): void {
    this.onChoose(file);
  }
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
