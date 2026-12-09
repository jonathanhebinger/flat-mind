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
  Header: [{ Key: citations_auteurs, Format: list }]`),
  "Personnes · 4.md": note(`id: "4"
Name: Personnes
Fields:
  - { Key: personnes_citations, Name: Citations, Type: relation, Multiple: true, Target: "[[Citations · 52]]", Inverse: citations_auteurs }
Layout:
  Footer: [{ Key: personnes_citations, Format: list }]`),
  "Penseurs · 5.md": note(`id: "5"\nName: Penseurs\nExtends: "[[Personnes · 4]]"\nFields: []`),
  "Sources · 3.md": note(`id: "3"\nName: Sources\nFields: []`),
  "Ce cours · 4Z.md": note(`id: 4Z\nName: Ce cours\nType: "[[Sources · 3]]"`),
  "Livre · 4L.md": note(`id: 4L\nName: Livre\nType: "[[Sources · 3]]"`),
  "Mao · 56.md": note(`id: "56"\nName: Mao\nType: "[[Personnes · 4]]"`),
  "Chat · 55.md": note(`id: "55"\nName: Chat\nType: "[[Citations · 52]]"\ncitations_source: ["[[Ce cours · 4Z]]"]`, "Le corps.\n"),
  "Pomme · 57.md": note(`id: "57"\nName: Pomme\nType: "[[Citations · 52]]"`),
};

async function start(active = "Chat · 55.md") {
  const ctx = await startPlugin(SEED, ON);
  const presentation = ctx.plugin.module("presentation")!;
  const types = ctx.plugin.module("types")!;
  const fm = (p: string) => ctx.app.metadataCache.getFileCache(ctx.file(p))?.frontmatter as Record<string, any>;
  const view = new PropertiesView({ app: ctx.app } as any, presentation);
  view.load();
  ctx.app.workspace.active = ctx.file(active);
  await view.onOpen();
  view.render();
  const row = (label: string) =>
    [...view.contentEl.querySelectorAll<HTMLElement>(".flat-mind-prop")].find((r) => r.querySelector(".flat-mind-prop-label")?.textContent === label)!;
  const zone = (path: string, z: "header" | "footer") => {
    const el = document.createElement("div");
    renderZone(presentation, types.registry.typeOf(ctx.file(path)).type!, ctx.file(path), el, z, () => {});
    return el;
  };
  const picker = async (add: HTMLElement) => {
    add.click();
    await settle(2);
    return (Modal as any).opened.at(-1) as FuzzySuggestModal<any>;
  };
  const button = (m: Modal, text: string) => [...m.contentEl.querySelectorAll("button")].find((b) => b.textContent === text)!;
  return { ...ctx, fm, view, row, zone, picker, button };
}

/** Enfants de la liste de cibles, dans l'ordre : étiquettes, ⇄, puis le bouton d'ajout. */
const order = (list: Element) => [...list.children].map((c) => (c.classList.contains("flat-mind-relation-add") ? "+" : c.textContent!.replace("×", "")));

describe("TASK-52 ajouter ou créer depuis une liste de relations", () => {
  it("le + termine la liste, vide ou renseignée, en en-tête, en pied et dans le panneau, sans doublon", async () => {
    const { zone, row, fm, picker, file } = await start();
    // Relation directe vide, au format liste dans l'en-tête de Chat.
    let header = zone("Chat · 55.md", "header").querySelector(".flat-mind-chips.is-list")!;
    expect(order(header)).toEqual(["⇄", "+"]);
    expect(header.querySelector(".flat-mind-relation-add")!.getAttribute("aria-label")).toBe("Ajouter ou créer : Auteurs");
    // Choix d'une fiche existante.
    const modal = await picker(header.querySelector<HTMLElement>(".flat-mind-relation-add")!);
    modal.choose(file("Mao · 56.md"));
    await settle(20);
    expect(fm("Chat · 55.md").citations_auteurs).toEqual(["[[Mao · 56|Mao]]"]);
    expect(fm("Mao · 56.md").personnes_citations).toEqual(["[[Chat · 55|Chat]]"]);
    header = zone("Chat · 55.md", "header").querySelector(".flat-mind-chips.is-list")!;
    expect(order(header)).toEqual(["Mao", "⇄", "+"]);
    // Inverse dans le pied de Mao, renseignée.
    const footer = zone("Mao · 56.md", "footer").querySelector(".flat-mind-chips.is-list")!;
    expect(order(footer)).toEqual(["Chat", "⇄", "+"]);
    // Panneau : un seul + par relation, dans la liste.
    expect(row("Auteurs").querySelectorAll(".flat-mind-relation-add")).toHaveLength(1);
    expect(row("Auteurs").querySelector(".flat-mind-chips > .flat-mind-relation-add")).toBeTruthy();
  });

  it("création directe sans recherche : type cible et sous-types proposés, fiche liée, inverse écrit, on reste sur la fiche d'origine", async () => {
    const { zone, picker, fm, app, button } = await start();
    const add = zone("Chat · 55.md", "header").querySelector<HTMLElement>(".flat-mind-relation-add")!;
    const modal = await picker(add);
    const first = (modal as any).getSuggestions("")[0];
    expect(first.item).toEqual({ create: "" });
    const el = document.createElement("div");
    (modal as any).renderSuggestion(first, el);
    expect(el.firstElementChild!.textContent).toBe("Créer une fiche…");
    modal.choose(first.item);
    await settle();
    const create = (Modal as any).opened.at(-1) as Modal;
    expect(create.titleEl.textContent).toBe("Nouvelle fiche");
    const select = create.contentEl.querySelector<HTMLSelectElement>("select")!;
    expect([...select.options].map((o) => o.value)).toEqual(["Penseurs · 5.md", "Personnes · 4.md"]);
    expect(select.value).toBe("Personnes · 4.md");
    const input = create.contentEl.querySelector<HTMLInputElement>("input")!;
    expect(input.value).toBe("");
    input.value = "Confucius";
    input.dispatchEvent(new Event("input"));
    button(create, "Créer").click();
    await settle(40);
    const confucius = app.vault.getMarkdownFiles().find((f: any) => f.basename.startsWith("Confucius"))!;
    expect(fm("Chat · 55.md").citations_auteurs).toEqual([`[[${confucius.basename}|Confucius]]`]);
    expect(fm(confucius.path).personnes_citations).toEqual(["[[Chat · 55|Chat]]"]);
    expect(app.workspace.getActiveFile()!.path).toBe("Chat · 55.md");
  });

  it("depuis l'inverse : choisir une citation l'ajoute des deux côtés ; annuler ne change rien", async () => {
    const { row, picker, fm, file } = await start("Mao · 56.md");
    const citations = row("Citations");
    const before = JSON.stringify([fm("Mao · 56.md"), fm("Pomme · 57.md")]);
    (await picker(citations.querySelector<HTMLElement>(".flat-mind-relation-add")!)).close();
    await settle(10);
    expect(JSON.stringify([fm("Mao · 56.md"), fm("Pomme · 57.md")])).toBe(before);
    const modal = await picker(row("Citations").querySelector<HTMLElement>(".flat-mind-relation-add")!);
    modal.choose(file("Pomme · 57.md"));
    await settle(20);
    expect(fm("Mao · 56.md").personnes_citations).toEqual(["[[Pomme · 57|Pomme]]"]);
    expect(fm("Pomme · 57.md").citations_auteurs).toEqual(["[[Mao · 56|Mao]]"]);
  });

  it("relation simple déjà occupée : le + reste disponible et la règle de remplacement s'applique", async () => {
    const { row, picker, fm, file } = await start();
    const source = row("Source");
    expect(order(source.querySelector(".flat-mind-chips")!)).toEqual(["Ce cours", "+"]);
    const modal = await picker(source.querySelector<HTMLElement>(".flat-mind-relation-add")!);
    modal.choose(file("Livre · 4L.md"));
    await settle(20);
    expect(fm("Chat · 55.md").citations_source).toEqual(["[[Livre · 4L|Livre]]"]);
  });
});
