// @vitest-environment jsdom
import { Modal } from "obsidian";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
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
  "Sources · 3.md": note(`id: "3"
Name: Sources
Fields:
  - { Key: sources_nature, Name: Nature, Type: select, Values: [Livre, Vidéo, Podcast] }
  - { Key: sources_auteurs, Name: Auteurs, Type: relation, Multiple: true, Target: "[[Personnes · 4]]", Inverse: personnes_oeuvres }`),
  "Podcasts · P.md": note(`id: P\nName: Podcasts\nExtends: "[[Sources · 3]]"\nFields: []`),
  "Personnes · 4.md": note(`id: "4"
Name: Personnes
Fields:
  - { Key: personnes_oeuvres, Name: Oeuvres, Type: relation, Multiple: true, Target: "[[Sources · 3]]", Inverse: sources_auteurs }`),
  "Citations · 52.md": note(`id: "52"
Name: Citations
Fields:
  - { Key: citations_auteurs, Name: Auteurs, Type: relation, Multiple: true, Target: "[[Personnes · 4]]" }`),
  "Ce cours · 4Z.md": note(`id: 4Z\nName: Ce cours\nType: "[[Sources · 3]]"\nsources_nature: Vidéo\nsources_auteurs: []`),
  "Lex · L1.md": note(`id: L1\nName: Lex\nType: "[[Podcasts · P]]"\nsources_nature: Podcast\nsources_auteurs: []`),
};

async function start() {
  const ctx = await startPlugin(SEED, ON);
  const types = ctx.plugin.module("types")!;
  const fields = (path: string) => ctx.app.metadataCache.getFileCache(ctx.file(path)).frontmatter.Fields;
  const def = (type: string, key: string) => types.registry.current.resolveType(type)!.fields.find((f) => f.key === key)!;
  return { ...ctx, types, fields, def };
}

/** Pilote la dernière modale ouverte par son DOM. */
function modal() {
  const m = (Modal as any).opened.at(-1) as Modal;
  const q = <T extends Element>(sel: string) => m.contentEl.querySelector<T>(sel);
  const setting = (name: string) =>
    [...m.contentEl.querySelectorAll<HTMLElement>(".setting-item")].find((s) => s.querySelector(".setting-item-name")?.textContent === name);
  const type = (sel: string, value: string) => {
    const input = q<HTMLInputElement>(sel)!;
    input.value = value;
    input.dispatchEvent(new Event("input"));
  };
  const choose = (sel: string, value: string) => {
    const select = q<HTMLSelectElement>(sel)!;
    select.value = value;
    select.dispatchEvent(new Event("change"));
  };
  const button = (text: string) => [...m.contentEl.querySelectorAll("button")].find((b) => b.textContent === text)!;
  const click = async (text: string) => {
    button(text).click();
    await settle();
  };
  const visible = (name: string) => {
    const s = setting(name);
    return !!s && s.style.display !== "none";
  };
  return { m, q, setting, type, choose, click, button, visible, isOpen: () => (Modal as any).opened.includes(m) };
}

describe("TASK-15 définitions de champs dans une modale", () => {
  it("création : libellé, clé proposée puis modifiable, type ; clé unique parmi les champs du modèle", async () => {
    const { types, file, fields } = await start();
    types.openFieldModal(file("Sources · 3.md"), null, "text");
    let ui = modal();
    expect(ui.m.titleEl.textContent).toBe("Nouveau champ de « Sources »");
    ui.type(".flat-mind-field-name", "Date de lecture");
    expect(ui.q<HTMLInputElement>(".flat-mind-field-key")!.value).toBe("sources_date_de_lecture");
    ui.choose(".flat-mind-field-kind", "date");
    await ui.click("Enregistrer");
    expect(ui.isOpen()).toBe(false);
    expect(fields("Sources · 3.md").at(-1)).toEqual({ Key: "sources_date_de_lecture", Name: "Date de lecture", Type: "date" });
    // Une clé déjà prise par le modèle (ici par un champ du type) est refusée.
    types.openFieldModal(file("Podcasts · P.md"), null, "text");
    ui = modal();
    ui.type(".flat-mind-field-name", "Genre");
    ui.type(".flat-mind-field-key", "sources_nature");
    await ui.click("Enregistrer");
    expect(ui.isOpen()).toBe(true);
    expect(ui.q(".flat-mind-field-errors")!.textContent).toContain("La clé « sources_nature » est déjà utilisée par le champ « Nature » (Sources).");
    expect(fields("Podcasts · P.md")).toEqual([]);
  });

  it("modification : la clé reste stable quand le libellé change ; Annuler ne change rien", async () => {
    const { app, types, file, fields, def } = await start();
    const before = await app.vault.read(file("Sources · 3.md"));
    types.openFieldModal(file("Sources · 3.md"), def("Sources · 3.md", "sources_nature"));
    let ui = modal();
    expect(ui.q<HTMLInputElement>(".flat-mind-field-key")!.disabled).toBe(true);
    ui.type(".flat-mind-field-name", "Nature de la source");
    expect(ui.q<HTMLInputElement>(".flat-mind-field-key")!.value).toBe("sources_nature");
    await ui.click("Annuler");
    expect(await app.vault.read(file("Sources · 3.md"))).toBe(before);
    types.openFieldModal(file("Sources · 3.md"), def("Sources · 3.md", "sources_nature"));
    ui = modal();
    ui.type(".flat-mind-field-name", "Nature de la source");
    await ui.click("Enregistrer");
    expect(fields("Sources · 3.md")[0]).toEqual({ Key: "sources_nature", Name: "Nature de la source", Type: "select", Values: ["Livre", "Vidéo", "Podcast"] });
  });

  it("réglages selon le type : texte, sélection, relation avec cible et inverse", async () => {
    const { types, file, fields } = await start();
    types.openFieldModal(file("Citations · 52.md"), null, "text");
    const ui = modal();
    expect(ui.visible("Plusieurs lignes") && ui.visible("URL") && ui.visible("Plusieurs valeurs")).toBe(true);
    ui.choose(".flat-mind-field-kind", "select");
    expect(ui.visible("URL")).toBe(false);
    expect(ui.visible("Choix autorisés")).toBe(true);
    ui.choose(".flat-mind-field-kind", "relation");
    expect(ui.visible("Type cible") && ui.visible("Inverse") && ui.visible("Plusieurs cibles")).toBe(true);
    expect(ui.visible("Libellé du champ inverse")).toBe(false);
    ui.type(".flat-mind-field-name", "Sources");
    ui.choose(".flat-mind-field-target", "Sources · 3.md");
    const inverseOptions = [...ui.q<HTMLSelectElement>(".flat-mind-field-inverse")!.options].map((o) => o.textContent);
    expect(inverseOptions).toEqual(["Sans inverse", "Nouveau champ inverse…"]);
    ui.choose(".flat-mind-field-inverse", "__new__");
    expect(ui.visible("Libellé du champ inverse")).toBe(true);
    ui.type(".flat-mind-field-inverse-name", "Citations");
    await ui.click("Enregistrer");
    expect(fields("Citations · 52.md").at(-1)).toEqual({
      Key: "citations_sources",
      Name: "Sources",
      Type: "relation",
      Multiple: true,
      Target: "[[Sources · 3|Sources]]",
      Inverse: "sources_citations",
    });
    expect(fields("Sources · 3.md").at(-1)).toEqual({
      Key: "sources_citations",
      Name: "Citations",
      Type: "relation",
      Multiple: true,
      Target: "[[Citations · 52|Citations]]",
      Inverse: "citations_sources",
    });
    expect(types.registry.current.resolveType("Citations · 52.md")!.errors).toEqual([]);
    expect(types.registry.current.resolveType("Sources · 3.md")!.errors).toEqual([]);
    // Relation vers son propre type : l'option symétrique est proposée.
    types.openFieldModal(file("Citations · 52.md"), null, "relation");
    const self = modal();
    self.type(".flat-mind-field-name", "Voir aussi");
    self.choose(".flat-mind-field-target", "Citations · 52.md");
    self.choose(".flat-mind-field-inverse", "__self__");
    await self.click("Enregistrer");
    expect(fields("Citations · 52.md").at(-1)).toMatchObject({ Key: "citations_voir_aussi", Target: "[[Citations · 52|Citations]]", Inverse: "citations_voir_aussi" });
  });

  it("un changement incompatible est signalé ; les valeurs des fiches restent en place", async () => {
    const { app, types, file, fields, def } = await start();
    types.openFieldModal(file("Sources · 3.md"), def("Sources · 3.md", "sources_nature"));
    const ui = modal();
    const values = ui.q<HTMLTextAreaElement>(".flat-mind-field-values")!;
    values.value = "Livre\nVidéo";
    values.dispatchEvent(new Event("input"));
    await ui.click("Enregistrer");
    expect(ui.isOpen()).toBe(true);
    expect(ui.q(".flat-mind-field-incompatible")!.textContent).toContain("Changement incompatible : 1 fiche(s)");
    expect(ui.q(".flat-mind-field-incompatible")!.textContent).toContain("Lex : « Podcast » hors des choix du type");
    expect(fields("Sources · 3.md")[0].Values).toEqual(["Livre", "Vidéo", "Podcast"]);
    await ui.click("Enregistrer quand même");
    expect(fields("Sources · 3.md")[0].Values).toEqual(["Livre", "Vidéo"]);
    expect(app.metadataCache.getFileCache(file("Lex · L1.md")).frontmatter.sources_nature).toBe("Podcast");
  });

  it("un clic sur une ligne du type ouvre la modale ; un champ hérité s'ouvre depuis son type d'origine", async () => {
    const { app, plugin, file, fields } = await start();
    const view = new PropertiesView({ app } as any, plugin.module("presentation")!);
    view.load();
    const open = async (path: string) => {
      app.workspace.active = file(path);
      await view.onOpen();
      view.render();
    };
    const row = (key: string) => view.contentEl.querySelector<HTMLElement>(`.flat-mind-def-row[data-key="${key}"]`)!;
    // Champ hérité, vu depuis Podcasts.
    await open("Podcasts · P.md");
    expect(row("sources_nature").querySelector(".flat-mind-def-origin")!.textContent).toBe("hérité de Sources");
    row("sources_nature").click();
    let ui = modal();
    expect(ui.m.titleEl.textContent).toBe("Champ « Nature » de « Sources »");
    expect(ui.q(".flat-mind-field-origin")!.textContent).toBe("Défini dans « Sources » et hérité par « Podcasts ».");
    await ui.click("Annuler");
    // Relation : désactiver « Plusieurs cibles » enregistre le réglage sur le type.
    await open("Sources · 3.md");
    row("sources_auteurs").click();
    ui = modal();
    expect(ui.q<HTMLSelectElement>(".flat-mind-field-target")!.value).toBe("Personnes · 4.md");
    expect(ui.q<HTMLSelectElement>(".flat-mind-field-inverse")!.value).toBe("personnes_oeuvres");
    ui.q<HTMLElement>(".flat-mind-field-multiple")!.click();
    await ui.click("Enregistrer");
    expect(fields("Sources · 3.md")[1]).toEqual({
      Key: "sources_auteurs",
      Name: "Auteurs",
      Type: "relation",
      Target: "[[Personnes · 4|Personnes]]",
      Inverse: "personnes_oeuvres",
    });
    // Retirer l'inverse : le champ en retour devient une relation sans inverse, sans erreur.
    await open("Sources · 3.md");
    row("sources_auteurs").click();
    ui = modal();
    ui.choose(".flat-mind-field-inverse", "");
    await ui.click("Enregistrer");
    expect(fields("Sources · 3.md")[1].Inverse).toBeUndefined();
    expect(fields("Personnes · 4.md")[0].Inverse).toBeUndefined();
    const model = plugin.module("types")!.registry.current;
    expect(model.resolveType("Sources · 3.md")!.errors).toEqual([]);
    expect(model.resolveType("Personnes · 4.md")!.errors).toEqual([]);
  });
});

describe("TASK-26 suppression d'une définition depuis sa modale", () => {
  it("les lignes de la définition n'ont plus de corbeille ; la suppression passe par la modale et sa confirmation", async () => {
    const { app, plugin, types, file, fields } = await start();
    const view = new PropertiesView({ app } as any, plugin.module("presentation")!);
    view.load();
    app.workspace.active = file("Sources · 3.md");
    await view.onOpen();
    view.render();
    expect(view.contentEl.querySelectorAll(".flat-mind-def-row").length).toBe(2);
    expect(view.contentEl.querySelector(".flat-mind-def-row .flat-mind-icon-button")).toBeNull();

    const before = await app.vault.read(file("Sources · 3.md"));
    (view.contentEl.querySelector('.flat-mind-def-row[data-key="sources_auteurs"]') as HTMLElement).click();
    const ui = modal();
    await ui.click("Supprimer");
    let confirmation = modal();
    expect(confirmation.m.titleEl.textContent).toBe("Supprimer la relation « Auteurs »");
    expect(confirmation.m.contentEl.textContent).toContain("Retirer la relation « Auteurs » (sources_auteurs) de la définition de « Sources » ?");
    await confirmation.click("Annuler");
    expect(await app.vault.read(file("Sources · 3.md"))).toBe(before);
    expect(ui.isOpen()).toBe(true);

    await ui.click("Supprimer");
    confirmation = modal();
    await confirmation.click("Supprimer");
    expect(ui.isOpen()).toBe(false);
    expect(fields("Sources · 3.md").map((f: any) => f.Key)).toEqual(["sources_nature"]);
    // Le champ en retour reste, sans inverse ; les valeurs des fiches sont conservées.
    expect(fields("Personnes · 4.md")).toEqual([{ Key: "personnes_oeuvres", Name: "Oeuvres", Type: "relation", Multiple: true, Target: "[[Sources · 3]]" }]);
    expect(app.metadataCache.getFileCache(file("Ce cours · 4Z.md")).frontmatter).toHaveProperty("sources_auteurs");
    expect(types.registry.current.resolveType("Sources · 3.md")!.fields.map((f) => f.key)).toEqual(["sources_nature"]);
    view.render();
    expect([...view.contentEl.querySelectorAll(".flat-mind-def-row")].map((li) => li.getAttribute("data-key"))).toEqual(["sources_nature"]);
  });

  it("depuis un sous-type, une ligne héritée indique son origine et ne propose pas la suppression", async () => {
    const { types, file, def, fields } = await start();
    types.openFieldModal(file("Podcasts · P.md"), def("Podcasts · P.md", "sources_nature"));
    let ui = modal();
    expect(ui.button("Supprimer")).toBeUndefined();
    expect(ui.q(".flat-mind-field-inherited")!.textContent).toBe("Champ hérité : il se supprime depuis le type « Sources ».");
    await ui.click("Annuler");
    types.openFieldModal(file("Sources · 3.md"), def("Sources · 3.md", "sources_nature"));
    ui = modal();
    expect(ui.button("Supprimer")).toBeTruthy();
    await ui.click("Supprimer");
    await modal().click("Supprimer");
    expect(fields("Sources · 3.md").map((f: any) => f.Key)).toEqual(["sources_auteurs"]);
  });
});
