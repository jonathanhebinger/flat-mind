// @vitest-environment jsdom
import { FuzzySuggestModal, Modal } from "obsidian";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { renderZone } from "../src/presentation/layout-view";
import { PropertiesView } from "../src/presentation/panel";
import { installDomHelpers } from "./dom";
import { note } from "./fixtures";
import { settle, startPlugin } from "./helpers";

beforeAll(() => installDomHelpers());
beforeEach(() => {
  (Modal as any).opened = [];
});

const ON = { rootFolder: "", modules: { explorer: true, types: true, presentation: true } };
const SEED: Record<string, string> = {
  "Citations · 52.md": note(`id: "52"
Name: Citations
Fields:
  - { Key: citations_auteurs, Name: Auteurs, Type: relation, Multiple: true, Target: "[[Personnes · 4]]", Inverse: personnes_citations }
  - { Key: citations_source, Name: Source, Type: relation, Target: "[[Sources · 3]]" }
Layout:
  Footer: [citations_auteurs]`),
  "Personnes · 4.md": note(`id: "4"
Name: Personnes
Fields:
  - { Key: personnes_citations, Name: Citations, Type: relation, Multiple: true, Target: "[[Citations · 52]]", Inverse: citations_auteurs }`),
  "Penseurs · 5.md": note(`id: "5"\nName: Penseurs\nExtends: "[[Personnes · 4]]"\nFields: []`),
  "Sources · 3.md": note(`id: "3"\nName: Sources\nFields: []`),
  "Ce cours · 4Z.md": note(`id: 4Z\nName: Ce cours\nType: "[[Sources · 3]]"`),
  "Ray · 54.md": note(`id: "54"\nName: Ray\nType: "[[Penseurs · 5]]"`),
  "Mao · 56.md": note(`id: "56"\nName: Mao\nType: "[[Personnes · 4]]"\npersonnes_citations: []`),
  "Chat · 55.md": note(`id: "55"\nName: Chat\nType: "[[Citations · 52]]"\ncitations_auteurs: ["[[Mao · 56|Mao]]"]\ncitations_source: ["[[Ce cours · 4Z|Ce cours]]"]`, "Le corps.\n"),
};

async function start() {
  const ctx = await startPlugin(SEED, ON);
  const presentation = ctx.plugin.module("presentation")!;
  const fm = (p: string) => ctx.app.metadataCache.getFileCache(ctx.file(p))?.frontmatter as Record<string, any>;
  const view = new PropertiesView({ app: ctx.app } as any, presentation);
  view.load();
  ctx.app.workspace.active = ctx.file("Chat · 55.md");
  await view.onOpen();
  view.render();
  const row = (label: string) =>
    [...view.contentEl.querySelectorAll<HTMLElement>(".flat-mind-prop")].find((r) => r.querySelector(".flat-mind-prop-label")?.textContent === label)!;
  /** Ouvre le sélecteur de la relation depuis sa ligne ; renvoie la modale de recherche. */
  const picker = async (cell: HTMLElement) => {
    cell.querySelector<HTMLElement>(".flat-mind-relation-add")!.click();
    await settle(2);
    return (Modal as any).opened.at(-1) as FuzzySuggestModal<any>;
  };
  const created = () => ctx.app.vault.getMarkdownFiles().find((f: any) => f.basename.startsWith("Alok"));
  return { ...ctx, presentation, fm, view, row, picker, created };
}

/** Choisit la suggestion de création, puis renvoie la modale de création ouverte. */
async function chooseCreate(modal: FuzzySuggestModal<any>, query: string) {
  const suggestions = (modal as any).getSuggestions(query);
  const create = suggestions.at(-1);
  expect(create.item).toEqual({ create: query });
  const el = document.createElement("div");
  (modal as any).renderSuggestion(create, el);
  expect(el.firstElementChild!.textContent).toBe(`Créer « ${query} »…`);
  modal.choose(create.item);
  await settle();
  return (Modal as any).opened.at(-1) as Modal;
}

const button = (m: Modal, text: string) => [...m.contentEl.querySelectorAll("button")].find((b) => b.textContent === text)!;

describe("TASK-28 créer une note depuis le sélecteur de relation", () => {
  it("la création suit les résultats d'une recherche, même sans résultat ; sans recherche, « Créer une fiche… » est en tête (TASK-52)", async () => {
    const { row, picker } = await start();
    const modal = await picker(row("Auteurs"));
    // Recherche vide : « Créer une fiche… » (titre à saisir), puis toutes les cibles compatibles.
    expect((modal as any).getSuggestions("  ").map((s: any) => s.item.create ?? s.item.path)).toEqual(["", "Ray · 54.md"]);
    // Mao est déjà lié : seul Ray (sous-type compatible) est proposé, puis la création.
    const withResults = (modal as any).getSuggestions("ra");
    expect(withResults.map((s: any) => s.item.create ?? s.item.basename)).toEqual(["Ray · 54", "ra"]);
    expect((modal as any).getSuggestions("Alok").map((s: any) => s.item)).toEqual([{ create: "Alok" }]);
    expect((modal as any).instructions.map((i: any) => i.command)).toContain("↵");
  });

  it("crée la fiche du type cible avec le titre saisi, l'ajoute à la relation et l'inverse suit", async () => {
    const { row, picker, fm, created, app, file } = await start();
    const create = await chooseCreate(await picker(row("Auteurs")), "Alok Kanojia");
    expect(create.titleEl.textContent).toBe("Nouvelle fiche");
    expect(create.contentEl.querySelector<HTMLInputElement>("input")!.value).toBe("Alok Kanojia");
    const select = create.contentEl.querySelector<HTMLSelectElement>("select")!;
    // Types compatibles seulement : le type cible et son sous-type, sans « (sans type) ».
    expect([...select.options].map((o) => o.value)).toEqual(["Penseurs · 5.md", "Personnes · 4.md"]);
    expect(select.value).toBe("Personnes · 4.md");
    select.value = "Penseurs · 5.md";
    select.dispatchEvent(new Event("change"));
    button(create, "Créer").click();
    await settle(40);
    const alok = created()!;
    expect(fm(alok.path).Type).toContain("Penseurs · 5");
    expect(fm("Chat · 55.md").citations_auteurs).toEqual(["[[Mao · 56|Mao]]", expect.stringContaining("Alok Kanojia")]);
    expect(fm(alok.path).personnes_citations).toEqual([expect.stringContaining("Chat · 55")]);
    // On reste sur la fiche d'origine ; son corps est intact.
    expect(app.workspace.getActiveFile()?.path).toBe("Chat · 55.md");
    expect((await app.vault.read(file("Chat · 55.md"))).endsWith("Le corps.\n")).toBe(true);
  });

  it("relation à cible unique : la fiche créée remplace la cible, comme un choix existant", async () => {
    const { row, picker, fm } = await start();
    const create = await chooseCreate(await picker(row("Source")), "Lex Fridman");
    button(create, "Créer").click();
    await settle(40);
    expect(fm("Chat · 55.md").citations_source).toEqual([expect.stringContaining("Lex Fridman")]);
  });

  it("annuler ou échouer la création ne touche pas la relation", async () => {
    const { row, picker, fm, app, file, created } = await start();
    const before = await app.vault.read(file("Chat · 55.md"));
    let create = await chooseCreate(await picker(row("Auteurs")), "Alok Kanojia");
    create.close();
    await settle();
    expect(await app.vault.read(file("Chat · 55.md"))).toBe(before);
    expect(created()).toBeUndefined();
    // Échec de l'écriture du fichier.
    const vault = app.vault as any;
    const original = vault.create.bind(vault);
    vault.create = async () => {
      throw new Error("disque plein");
    };
    create = await chooseCreate(await picker(row("Auteurs")), "Alok Kanojia");
    button(create, "Créer").click();
    await settle(40);
    vault.create = original;
    expect(await app.vault.read(file("Chat · 55.md"))).toBe(before);
    expect(fm("Chat · 55.md").citations_auteurs).toEqual(["[[Mao · 56|Mao]]"]);
  });

  it("le même parcours fonctionne depuis le pied de note", async () => {
    const { presentation, plugin, file, fm } = await start();
    const el = document.createElement("div");
    const chat = file("Chat · 55.md");
    renderZone(presentation, plugin.module("types")!.registry.typeOf(chat).type!, chat, el, "footer", () => {});
    el.querySelector<HTMLElement>(".flat-mind-relation-add")!.click();
    await settle(2);
    const create = await chooseCreate((Modal as any).opened.at(-1), "Alok Kanojia");
    button(create, "Créer").click();
    await settle(40);
    expect(fm("Chat · 55.md").citations_auteurs).toHaveLength(2);
  });
});
