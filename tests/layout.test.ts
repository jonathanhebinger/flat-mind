// @vitest-environment jsdom
import { MarkdownView, Menu, Modal } from "obsidian";
import { parse } from "yaml";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
// @ts-expect-error script Node sans déclarations de types
import { migrateLayouts } from "../scripts/migrate-layout.mjs";
import { renderZone } from "../src/presentation/layout-view";
import { installDomHelpers } from "./dom";
import { note } from "./fixtures";
import { settle, startPlugin } from "./helpers";
import { hasRealVault, loadVault, REAL_VAULT } from "./vault-loader";

beforeAll(() => installDomHelpers());
beforeEach(() => {
  (Modal as any).opened = [];
});

const ON = { rootFolder: "", modules: { explorer: true, types: true, presentation: true } };
const SEED: Record<string, string> = {
  "Sources · 3.md": note(`id: "3"
Name: Sources
Fields:
  - { Key: sources_nature, Name: Nature, Type: select, Values: [Livre, Vidéo] }
  - { Key: sources_auteurs, Name: Auteurs, Type: relation, Multiple: true, Target: "[[Personnes · 4]]", Inverse: personnes_oeuvres }
Layout:
  Header: [Name, sources_nature, { Key: sources_auteurs, Format: list }]
  Footer: [Enfants, Créé le, Modifié le]`),
  "Podcasts · P.md": note(`id: P\nName: Podcasts\nExtends: "[[Sources · 3]]"\nFields: []`),
  "Personnes · 4.md": note(`id: "4"
Name: Personnes
Fields:
  - { Key: personnes_oeuvres, Name: Œuvres, Type: relation, Multiple: true, Target: "[[Sources · 3]]", Inverse: sources_auteurs }
Layout:
  Header: [Type, Parents]
  Footer: [{ Key: personnes_oeuvres, Format: list }]`),
  "Ce cours · 4Z.md": note(
    `id: 4Z\nName: Ce cours\nType: "[[Sources · 3]]"\nsources_nature: Vidéo\nsources_auteurs: ["[[Mao · 56]]"]\nautre: gardé\nCréé le: 2026-12-01\nModifié le: [2026-12-01, 2026-12-03]`,
    "Le corps.\n",
  ),
  "Mao · 56.md": note(`id: "56"\nName: Mao\nType: "[[Personnes · 4]]"\npersonnes_oeuvres: ["[[Ce cours · 4Z]]"]`),
  "Chapitre · 7.md": note(`id: "7"\nName: Chapitre\nParents: ["[[Ce cours · 4Z]]"]`),
};

async function start(seed = SEED) {
  const ctx = await startPlugin(seed, ON);
  const presentation = ctx.plugin.module("presentation")!;
  const types = ctx.plugin.module("types")!;
  const fm = (p: string) => ctx.app.metadataCache.getFileCache(ctx.file(p))?.frontmatter as Record<string, any>;
  const zone = (path: string, z: "header" | "footer") => {
    const el = document.createElement("div");
    renderZone(presentation, types.registry.typeOf(ctx.file(path)).type!, ctx.file(path), el, z, () => {});
    return el;
  };
  const rows = (el: HTMLElement) =>
    [...el.querySelectorAll<HTMLElement>(".flat-mind-layout-item")].map((r) => [r.querySelector(".flat-mind-layout-label")!.textContent, r.querySelector(".flat-mind-layout-value")!.textContent]);
  return { ...ctx, presentation, types, fm, zone, rows };
}

describe("TASK-10 disposition complète des fiches", () => {
  it("Layout se lit par type : zones, formats, héritage, clés inconnues et ancien format signalés", async () => {
    const bad = {
      ...SEED,
      "Idées · S.md": note(`id: S\nName: Idées\nFields: []\nLayout:\n  Header: [Inconnue, Name, Name]`),
      "Vieux · V.md": note(`id: V\nName: Vieux\nFields: []\nLayout:\n  Version: 3\n  Header:\n    - { Kind: prop, Token: base:Name, Format: inline }`),
    };
    const { types } = await start(bad);
    const podcasts = types.registry.current.resolveType("Podcasts · P.md")!;
    expect(podcasts.layoutOwner?.name).toBe("Sources");
    expect(podcasts.layout.header.map((i) => `${i.key}:${i.format}`)).toEqual(["Name:inline", "sources_nature:inline", "sources_auteurs:list"]);
    const idees = types.registry.current.resolveType("Idées · S.md")!;
    expect(idees.layout.header.map((i) => i.key)).toEqual(["Name"]);
    expect(idees.errors).toContain("Disposition : clé « Inconnue » inconnue, ignorée.");
    expect(idees.errors).toContain("Disposition : « Name » placé deux fois, seule la première place compte.");
    const vieux = types.registry.current.resolveType("Vieux · V.md")!;
    expect(vieux.layout).toEqual({ header: [], footer: [] });
    expect(vieux.errors[0]).toContain("ancien format");
  });

  it("la note affiche l'en-tête et le pied dans l'ordre configuré ; une valeur se modifie dans sa ligne", async () => {
    const { zone, rows, fm, app, file } = await start();
    const header = zone("Ce cours · 4Z.md", "header");
    expect(rows(header)).toEqual([
      ["Nom", "Ce cours"],
      ["Nature", "Vidéo"],
      ["Auteurs", "Mao×⇄"],
    ]);
    expect(header.querySelector('[data-key="sources_auteurs"]')!.classList.contains("is-list")).toBe(true);
    expect(header.querySelector('[data-key="sources_auteurs"] .flat-mind-chips.is-list')).toBeTruthy();
    expect(rows(zone("Ce cours · 4Z.md", "footer"))).toEqual([
      ["Enfants", "Chapitre"],
      ["Créé le", "2026-12-01"],
      ["Modifié le", "2026-12-03"],
    ]);

    const nature = header.querySelector<HTMLElement>('[data-key="sources_nature"] .flat-mind-prop-display')!;
    nature.click();
    const select = header.querySelector<HTMLSelectElement>('[data-key="sources_nature"] select')!;
    select.value = "Livre";
    header.querySelector<HTMLElement>('[data-key="sources_nature"] .flat-mind-edit-save')!.click();
    await settle();
    expect(fm("Ce cours · 4Z.md")).toMatchObject({ sources_nature: "Livre", autre: "gardé", sources_auteurs: ["[[Mao · 56]]"] });
    expect((await app.vault.read(file("Ce cours · 4Z.md"))).endsWith("Le corps.\n")).toBe(true);
  });

  it("Enfants et les dates sont en lecture seule ; Enfants suit Parents sans rien écrire dans le corps", async () => {
    const { zone, rows, app, file } = await start();
    const footer = zone("Ce cours · 4Z.md", "footer");
    expect(footer.querySelector(".flat-mind-prop-display, input, select, .flat-mind-icon-button")).toBeNull();
    const before = await app.vault.read(file("Ce cours · 4Z.md"));
    await app.vault.create("Annexe · 8.md", note(`id: "8"\nName: Annexe\nParents: ["[[Ce cours · 4Z]]"]`));
    await settle();
    expect(rows(zone("Ce cours · 4Z.md", "footer"))[0]).toEqual(["Enfants", "AnnexeChapitre"]);
    expect(await app.vault.read(file("Ce cours · 4Z.md"))).toBe(before);
  });

  it("une relation inverse placée dans le pied restitue ses liens sans rien réécrire", async () => {
    const { zone, rows, app, file } = await start();
    const before = await app.vault.read(file("Mao · 56.md"));
    const footer = zone("Mao · 56.md", "footer");
    expect(rows(footer)).toEqual([["Œuvres", "Ce cours×⇄"]]);
    expect(footer.querySelector(".flat-mind-layout-item.is-list")).toBeTruthy();
    expect(rows(zone("Mao · 56.md", "header"))).toEqual([
      ["Type", "Personnes"],
      ["Parents", ""],
    ]);
    await settle();
    expect(await app.vault.read(file("Mao · 56.md"))).toBe(before);
  });

  it("les bandeaux s'insèrent au-dessus et en dessous du corps, en aperçu en direct et en lecture", async () => {
    const { plugin, file } = await start();
    const root = document.body.createDiv();
    const sizer = root.createDiv({ cls: "markdown-source-view" }).createDiv({ cls: "cm-sizer" });
    sizer.createDiv({ cls: "cm-contentContainer" });
    sizer.createDiv({ cls: "embedded-backlinks" });
    const preview = root.createDiv({ cls: "markdown-reading-view" }).createDiv({ cls: "markdown-preview-sizer" });
    const modHeader = preview.createDiv({ cls: "mod-header" });
    modHeader.createDiv({ cls: "inline-title" });
    preview.createDiv({ cls: "markdown-preview-section" });
    const modFooter = preview.createDiv({ cls: "mod-footer" });
    modFooter.createDiv({ cls: "embedded-backlinks" });
    const view = Object.assign(Object.create(MarkdownView.prototype), { containerEl: root, contentEl: root, file: file("Ce cours · 4Z.md") });
    const decorate = () => (plugin.decorations as any).decorate(view);
    decorate();
    const classes = (el: Element) => [...el.children].map((c) => c.className);
    expect(classes(sizer)).toEqual(["flat-mind-decorations is-top", "cm-contentContainer", "flat-mind-decorations is-bottom", "embedded-backlinks"]);
    expect(classes(modHeader)).toEqual(["inline-title", "flat-mind-decorations is-top"]);
    expect(classes(modFooter)).toEqual(["flat-mind-decorations is-bottom", "embedded-backlinks"]);
    expect(sizer.querySelector(".is-top .flat-mind-layout.is-header")).toBeTruthy();
    expect(sizer.querySelector(".is-bottom .flat-mind-layout.is-footer")).toBeTruthy();
    // Redessiner ne duplique rien ; une saisie en cours n'est pas interrompue.
    sizer.querySelector<HTMLElement>('.is-top [data-key="sources_nature"] .flat-mind-prop-display')!.click();
    expect(document.activeElement?.tagName).toBe("SELECT");
    decorate();
    expect(classes(sizer)).toEqual(["flat-mind-decorations is-top", "cm-contentContainer", "flat-mind-decorations is-bottom", "embedded-backlinks"]);
    expect(sizer.querySelector('.is-top [data-key="sources_nature"] select')).toBe(document.activeElement);
    root.remove();
  });

  it("l'éditeur présente trois zones ; le glisser-déposer ordonne et change de zone ; Layout est enregistré sur le type", async () => {
    const { presentation, file, fm, app, types } = await start();
    const before = await app.vault.read(file("Ce cours · 4Z.md"));
    presentation.openLayoutEditor(file("Sources · 3.md"));
    const m = (Modal as any).opened.at(-1) as Modal;
    const keys = (z: string) => [...m.contentEl.querySelectorAll<HTMLElement>(`.flat-mind-layout-zone[data-zone="${z}"] .flat-mind-layout-row`)].map((r) => r.dataset.key);
    const row = (key: string) => m.contentEl.querySelector<HTMLElement>(`.flat-mind-layout-row[data-key="${key}"]`)!;
    const zoneEl = (z: string) => m.contentEl.querySelector<HTMLElement>(`.flat-mind-layout-zone[data-zone="${z}"]`)!;
    const drag = (key: string, onto: HTMLElement) => {
      row(key).dispatchEvent(new Event("dragstart", { bubbles: true }));
      onto.dispatchEvent(new Event("dragover", { bubbles: true, cancelable: true }));
      onto.dispatchEvent(new Event("drop", { bubbles: true, cancelable: true }));
    };
    expect([...m.contentEl.querySelectorAll(".flat-mind-layout-zone-title")].map((t) => t.textContent)).toEqual(["En-tête", "Pied de note", "Masqué"]);
    expect(keys("header")).toEqual(["Name", "sources_nature", "sources_auteurs"]);
    expect(keys("footer")).toEqual(["Enfants", "Créé le", "Modifié le"]);
    expect(keys("hidden")).toEqual(["Type", "Parents"]);

    drag("Parents", row("Name"));
    expect(keys("header")).toEqual(["Parents", "Name", "sources_nature", "sources_auteurs"]);
    drag("Name", row("sources_auteurs"));
    expect(keys("header")).toEqual(["Parents", "sources_nature", "sources_auteurs", "Name"]);
    drag("Modifié le", zoneEl("hidden"));
    expect(keys("hidden")).toEqual(["Type", "Modifié le"]);
    drag("sources_auteurs", zoneEl("footer"));
    expect(keys("footer")).toEqual(["Enfants", "Créé le", "sources_auteurs"]);
    // Sans glisser-déposer : le menu d'actions de l'élément (TASK-53).
    row("Type").querySelector<HTMLElement>(".flat-mind-layout-label")!.click();
    (Menu as any).last.items.find((i: any) => i.title === "Déplacer vers Pied de note").handler();
    expect(keys("footer")).toEqual(["Enfants", "Créé le", "sources_auteurs", "Type"]);
    // Format : seulement pour les éléments à plusieurs valeurs hors de Masqué.
    expect(row("sources_nature").querySelector(".flat-mind-layout-format")).toBeNull();
    const toggle = row("Parents").querySelector<HTMLButtonElement>(".flat-mind-layout-format")!;
    expect(toggle.textContent).toBe("En ligne");
    toggle.click();
    expect(row("Parents").querySelector(".flat-mind-layout-format")!.textContent).toBe("En liste");

    [...m.contentEl.querySelectorAll("button")].find((b) => b.textContent === "Enregistrer")!.click();
    await settle();
    expect(fm("Sources · 3.md").Layout).toEqual({
      Header: [{ Key: "Parents", Format: "list" }, "sources_nature", "Name"],
      Footer: ["Enfants", "Créé le", { Key: "sources_auteurs", Format: "list" }, "Type"],
    });
    expect(fm("Sources · 3.md").Fields).toHaveLength(2);
    expect(await app.vault.read(file("Ce cours · 4Z.md"))).toBe(before);
    // Rouvert : la disposition enregistrée ; un sous-type la voit comme héritée.
    expect(types.registry.current.resolveType("Podcasts · P.md")!.layout.footer.map((i) => i.key)).toEqual(["Enfants", "Créé le", "sources_auteurs", "Type"]);
    presentation.openLayoutEditor(file("Podcasts · P.md"));
    const sub = (Modal as any).opened.at(-1) as Modal;
    expect(sub.contentEl.querySelector(".flat-mind-layout-inherited")!.textContent).toContain("héritée de « Sources »");
  });
});

describe("TASK-10 reprise des anciennes dispositions", () => {
  const legacy = (header: string, footer: string) => `Layout:\n  Version: 3\n  Header:${header}\n  Footer:${footer}`;
  const item = (token: string, format = "inline") => `\n    - id: block_${token.replace(/\W/g, "")}\n      Kind: prop\n      Token: ${token}\n      Format: ${format}`;

  it("ordre, zone et format repris ; notes non-types laissées ; rejouable", () => {
    const seed = {
      "Idées · S.md": note(
        `id: S\nName: Idées\nFields: []\n${legacy(item("base:Name") + item("base:Parents") + item("statut"), item("idees_idees") + item("base:Children", "list"))}\nTypeName: Idée`,
        "Corps.\n",
      ),
      "Journal · A.md": note(`id: A\nName: Journal\n${legacy(" []", item("base:Children", "list"))}`),
      "Ancien · H.md": note(`id: H\nName: Ancien\nFields: []\nHeader: [Parents, Créé le]`),
      "Inconnu · I.md": note(`id: I\nName: Inconnu\nFields: []\n${legacy(item("base:Mystère"), " []")}`),
    };
    const { files, report } = migrateLayouts(seed);
    expect(Object.keys(files).sort()).toEqual(["Ancien · H.md", "Idées · S.md", "Inconnu · I.md"]);
    expect(files["Idées · S.md"]).toBe(
      note(`id: S\nName: Idées\nFields: []\nLayout:\n  Header:\n    - Name\n    - Parents\n    - statut\n  Footer:\n    - idees_idees\n    - Key: Enfants\n      Format: list\nTypeName: Idée`, "Corps.\n"),
    );
    expect(parse(files["Ancien · H.md"].split("---")[1])).toEqual({ id: "H", Name: "Ancien", Fields: [], Layout: { Header: ["Parents", "Créé le"], Footer: [] } });
    expect(report.notTypes).toEqual(["Journal · A.md"]);
    expect(report.warnings).toEqual(["Inconnu · I.md : Header : jeton « base:Mystère » inconnu, non repris."]);
    expect(Object.keys(migrateLayouts({ ...seed, ...files }).files)).toEqual([]);
  });

  it.skipIf(!hasRealVault)("coffre réel : Sources et Idées retrouvent leur en-tête et leur pied", async () => {
    const vault = loadVault(REAL_VAULT);
    const migrated = { ...vault, ...migrateLayouts(vault).files };
    const { plugin } = await startPlugin(migrated, { rootFolder: "Flat Mind", modules: { explorer: true, types: true, presentation: true } });
    const layout = (name: string) => {
      const t = plugin.module("types")!.registry.current.resolveType(`Flat Mind/${name}.md`)!;
      return { header: t.layout.header.map((i) => `${i.key}:${i.format}`), footer: t.layout.footer.map((i) => `${i.key}:${i.format}`), errors: t.errors.filter((e) => e.startsWith("Disposition") || e.includes("Layout")) };
    };
    // Le coffre réel évolue (dispositions réorganisées dans la modale) : on vérifie que la reprise
    // reste lisible et sans erreur, et que les éléments repris de l'ancienne disposition y sont.
    const sources = layout("Sources · 3");
    expect(sources.errors).toEqual([]);
    expect(sources.header).toEqual(expect.arrayContaining(["Parents:inline", "sources_nature:inline"]));
    expect(sources.footer).toEqual(expect.arrayContaining(["Enfants:list"]));
    const idees = layout("Idées · S");
    expect(idees.errors).toEqual([]);
    expect(idees.header).toEqual(expect.arrayContaining(["Name:inline", "Parents:inline", "idees_concepts:inline", "statut:inline"]));
    expect(idees.footer).toEqual(expect.arrayContaining(["idees_idees:inline", "Enfants:inline"]));
  });
});
