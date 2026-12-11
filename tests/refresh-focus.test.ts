// @vitest-environment jsdom
import { MarkdownView, Modal } from "obsidian";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PropertiesView } from "../src/presentation/panel";
import { editingWithin } from "../src/ui/a11y";
import { installDomHelpers } from "./dom";
import { note } from "./fixtures";
import { settle, startPlugin } from "./helpers";

beforeAll(() => installDomHelpers());
beforeEach(() => {
  (Modal as any).opened = [];
  document.body.empty();
});

const ON = { rootFolder: "", modules: { explorer: true, types: true, presentation: true } };
const SEED: Record<string, string> = {
  "Sources · 3.md": note(`id: "3"
Name: Sources
Fields:
  - { Key: sources_nature, Name: Nature, Type: select, Values: [Livre, Vidéo] }
  - { Key: sources_auteurs, Name: Auteurs, Type: relation, Multiple: true, Target: "[[Personnes · 4]]" }
Layout:
  Header: [Name, sources_nature, sources_auteurs]`),
  "Personnes · 4.md": note(`id: "4"\nName: Personnes\nFields: []`),
  "Mao · 56.md": note(`id: "56"\nName: Mao\nType: "[[Personnes · 4]]"`),
  "Ce cours · 4Z.md": note(`id: 4Z\nName: Ce cours\nType: "[[Sources · 3]]"\nsources_nature: Vidéo`),
};

async function start() {
  const ctx = await startPlugin(SEED, ON);
  const view = new PropertiesView({ app: ctx.app } as any, ctx.plugin.module("presentation")!);
  view.load();
  document.body.appendChild(view.contentEl);
  ctx.app.workspace.active = ctx.file("Ce cours · 4Z.md");
  await view.onOpen();
  view.render();
  const setNature = async (v: string) => {
    await ctx.app.fileManager.processFrontMatter(ctx.file("Ce cours · 4Z.md"), (fm: any) => {
      fm.sources_nature = v;
    });
    await settle();
  };
  return { ...ctx, view, setNature };
}

describe("TASK-55 propriétés à jour quand un bouton garde le focus (mobile)", () => {
  it("editingWithin : seuls les champs de saisie comptent, pas les boutons ni les puces", () => {
    const box = document.body.createDiv();
    const button = box.createEl("button");
    const chip = box.createSpan({ attr: { tabindex: "0" } });
    const text = box.createEl("input", { type: "text" });
    const check = box.createEl("input", { type: "checkbox" });
    for (const [el, editing] of [[button, false], [chip, false], [check, false], [text, true]] as const) {
      el.focus();
      expect(editingWithin(box), el.outerHTML).toBe(editing);
    }
    expect(editingWithin(document.body.createDiv())).toBe(false);
  });

  it("panneau : un bouton sous le focus (rendu par une fenêtre de choix) n'empêche pas l'actualisation, et le focus y revient", async () => {
    const { view, setNature } = await start();
    const add = () => view.contentEl.querySelector<HTMLElement>('[aria-label="Ajouter ou créer : Auteurs"]')!;
    add().focus();
    expect(document.activeElement).toBe(add());
    await setNature("Livre");
    expect(view.contentEl.textContent).toContain("Livre");
    expect(view.contentEl.textContent).not.toContain("Vidéo");
    // Le focus est rendu au bouton équivalent du panneau redessiné.
    expect(document.activeElement).toBe(add());
  });

  it("panneau : pendant une saisie, l'actualisation attend la sortie du champ", async () => {
    const { view, setNature } = await start();
    const input = view.contentEl.createEl("input", { type: "text" });
    input.focus();
    await setNature("Livre");
    expect(view.contentEl.contains(input)).toBe(true);
    input.blur();
    view.contentEl.dispatchEvent(new FocusEvent("focusout"));
    await new Promise((r) => setTimeout(r, 80));
    expect(view.contentEl.contains(input)).toBe(false);
    expect(view.contentEl.textContent).toContain("Livre");
  });

  it("bandeau de la note : un libellé sous le focus n'empêche pas l'actualisation", async () => {
    const { plugin, file, setNature } = await start();
    const root = document.body.createDiv();
    const sizer = root.createDiv({ cls: "markdown-source-view" }).createDiv({ cls: "cm-sizer" });
    sizer.createDiv({ cls: "cm-contentContainer" });
    const view = Object.assign(Object.create(MarkdownView.prototype), { containerEl: root, contentEl: root, file: file("Ce cours · 4Z.md") });
    const decorate = () => (plugin.decorations as any).decorate(view);
    decorate();
    const header = () => root.querySelector<HTMLElement>(".flat-mind-decorations.is-top")!;
    const label = () => [...header().querySelectorAll<HTMLElement>(".flat-mind-layout-label")].find((l) => l.textContent === "Nature")!;
    label().focus();
    await setNature("Livre");
    decorate();
    expect(header().textContent).toContain("Livre");
    expect(document.activeElement).toBe(label());
  });
});

describe("TASK-54 le type comme parent par défaut d'une fiche créée", () => {
  const submit = async (m: Modal, name: string) => {
    const input = m.contentEl.querySelector<HTMLInputElement>("input")!;
    input.value = name;
    input.dispatchEvent(new Event("input"));
    [...m.contentEl.querySelectorAll("button")].find((b) => b.textContent === "Créer")!.click();
    await settle();
  };
  const chips = (m: Modal) => [...m.contentEl.querySelectorAll(".flat-mind-chip")].map((c) => c.firstChild!.textContent);

  it("depuis l'onglet Types : la fiche est créée sous son type ; le parent suit un changement de type", async () => {
    const { plugin, app, file } = await start();
    const types = plugin.module("types")!;
    types.openCreateModal({ type: file("Sources · 3.md") });
    const m = (Modal as any).opened.at(-1) as Modal;
    expect(chips(m)).toEqual(["Sources"]);
    const select = m.contentEl.querySelector<HTMLSelectElement>("select")!;
    select.value = "Personnes · 4.md";
    select.dispatchEvent(new Event("change"));
    expect(chips(m)).toEqual(["Personnes"]);
    select.value = "Sources · 3.md";
    select.dispatchEvent(new Event("change"));
    await submit(m, "Un livre");
    const created = app.vault.getMarkdownFiles().find((f: any) => f.basename.startsWith("Un livre"))!;
    const fm = app.metadataCache.getFileCache(created).frontmatter;
    expect(fm.Type).toContain("Sources · 3");
    expect(fm.Parents).toEqual(["[[Sources · 3|Sources]]"]);
  });

  it("parent retiré à la main : un changement de type ne le remet pas ; parents fournis par le contexte : type non ajouté", async () => {
    const { plugin, file } = await start();
    const types = plugin.module("types")!;
    types.openCreateModal({ type: file("Sources · 3.md") });
    const m = (Modal as any).opened.at(-1) as Modal;
    m.contentEl.querySelector<HTMLElement>(".flat-mind-chip-remove")!.click();
    expect(chips(m)).toEqual([]);
    const select = m.contentEl.querySelector<HTMLSelectElement>("select")!;
    select.value = "Personnes · 4.md";
    select.dispatchEvent(new Event("change"));
    expect(chips(m)).toEqual([]);

    types.openCreateModal({ type: file("Sources · 3.md"), parents: [file("Mao · 56.md")] });
    expect(chips((Modal as any).opened.at(-1))).toEqual(["Mao"]);
    types.openCreateModal({});
    const blank = (Modal as any).opened.at(-1) as Modal;
    expect(chips(blank)).toEqual([]);
    const s = blank.contentEl.querySelector<HTMLSelectElement>("select")!;
    s.value = "Sources · 3.md";
    s.dispatchEvent(new Event("change"));
    expect(chips(blank)).toEqual(["Sources"]);
  });
});
