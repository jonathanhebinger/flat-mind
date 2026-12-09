// @vitest-environment jsdom
import { Menu, Modal, setFakeLanguage } from "obsidian";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { detectLanguage, language, systemLabel } from "../src/core/i18n";
import { PropertiesView } from "../src/presentation/panel";
import { renderZone } from "../src/presentation/layout-view";
import { installDomHelpers } from "./dom";
import { note } from "./fixtures";
import { settle, startPlugin } from "./helpers";

beforeAll(() => installDomHelpers());
beforeEach(() => {
  (Modal as any).opened = [];
  (Menu as any).last = null;
});
afterEach(() => (setFakeLanguage as any)("fr"));

const ON = { rootFolder: "", modules: { explorer: true, types: true, presentation: true, timestamps: true } };
const SEED: Record<string, string> = {
  "Sources · 3.md": note(`id: "3"
Name: Sources
Fields:
  - { Key: sources_nature, Name: Nature, Type: select, Values: [Livre, Vidéo] }
Layout:
  Header: [Name, sources_nature]
  Footer: [Créé le]`),
  "Ce cours · 4Z.md": note(`id: 4Z\nName: Ce cours\nType: "[[Sources · 3]]"\nParents: ["[[Sources · 3]]"]\nsources_nature: Vidéo\nCréé le: "2026-12-01"\nModifié le: ["2026-12-01"]`),
};
const storage = (v: string | null) => ({ getItem: () => v });

async function start(lang: string) {
  (setFakeLanguage as any)(lang);
  const ctx = await startPlugin(SEED, ON);
  const writes: string[] = [];
  ctx.app.vault.on("modify", (f: any) => writes.push(f.path));
  const view = new PropertiesView({ app: ctx.app } as any, ctx.plugin.module("presentation")!);
  view.load();
  ctx.app.workspace.active = ctx.file("Ce cours · 4Z.md");
  await view.onOpen();
  view.render();
  const panelLabels = () => [...view.contentEl.querySelectorAll(".flat-mind-prop-label")].map((l) => l.textContent);
  const zone = (z: "header" | "footer") => {
    const el = document.createElement("div");
    const f = ctx.file("Ce cours · 4Z.md");
    renderZone(ctx.plugin.module("presentation")!, ctx.plugin.module("types")!.registry.typeOf(f).type!, f, el, z, () => {});
    return [...el.querySelectorAll(".flat-mind-layout-item > .flat-mind-layout-label")].map((l) => l.textContent);
  };
  const fm = (p: string) => ctx.app.metadataCache.getFileCache(ctx.file(p)).frontmatter as Record<string, any>;
  return { ...ctx, writes, panelLabels, zone, fm };
}

describe("TASK-49 libellés des champs système selon la langue d'Obsidian", () => {
  it("détection : getLanguage (1.8.7+), sinon le réglage local des versions antérieures, sinon l'anglais", () => {
    expect(detectLanguage(() => "fr", storage(null))).toBe("fr");
    expect(detectLanguage(() => "en", storage("fr"))).toBe("en");
    expect(detectLanguage(() => "de", storage(null))).toBe("en");
    expect(detectLanguage(() => "zh-TW", storage(null))).toBe("en");
    // Obsidian 1.7.2 : pas d'API, réglage `language` du stockage local (absent = anglais).
    expect(detectLanguage(null, storage("fr"))).toBe("fr");
    expect(detectLanguage(null, storage(null))).toBe("en");
    expect(detectLanguage(null, null)).toBe("en");
    expect(detectLanguage(() => { throw new Error("indisponible"); }, storage("fr"))).toBe("fr");
  });

  it("français : Nom, Créé le, Enfants ; champ personnalisé inchangé ; aucun fichier réécrit", async () => {
    const { panelLabels, zone, writes } = await start("fr");
    expect(language()).toBe("fr");
    expect(panelLabels()).toEqual(expect.arrayContaining(["Nom", "Type", "Parents", "Identifiant", "Créé le", "Modifié le", "Nature"]));
    expect(zone("header")).toEqual(["Nom", "Nature"]);
    expect(zone("footer")).toEqual(["Créé le"]);
    await settle(5);
    expect(writes).toEqual([]);
  });

  it("anglais : Name, Created on, Children ; les clés YAML restent canoniques ; locale non traduite → anglais", async () => {
    const { panelLabels, zone, writes, fm } = await start("en");
    expect(systemLabel("Enfants")).toBe("Children");
    expect(systemLabel("Période")).toBe("Period");
    expect(systemLabel("sources_nature")).toBe("sources_nature");
    expect(panelLabels()).toEqual(expect.arrayContaining(["Name", "Type", "Parents", "ID", "Created on", "Modified on", "Nature"]));
    expect(panelLabels()).not.toContain("Créé le");
    expect(zone("header")).toEqual(["Name", "Nature"]);
    expect(zone("footer")).toEqual(["Created on"]);
    await settle(5);
    expect(writes).toEqual([]);
    expect(fm("Ce cours · 4Z.md")["Créé le"]).toBe("2026-12-01");
    (setFakeLanguage as any)("de");
    await start("de");
    expect(language()).toBe("en");
  });

  it("disposition sous libellés anglais : enregistrer écrit les clés canoniques", async () => {
    const ctx = await start("en");
    ctx.plugin.module("presentation")!.openLayoutEditor(ctx.file("Sources · 3.md"));
    const m = (Modal as any).opened.at(-1) as Modal;
    const row = (key: string) => m.contentEl.querySelector<HTMLElement>(`.flat-mind-layout-row[data-key="${key}"]`)!;
    expect(row("Créé le").querySelector(".flat-mind-layout-label")!.textContent).toBe("Created on");
    expect(row("Enfants").querySelector(".flat-mind-layout-label")!.textContent).toBe("Children");
    expect(row("sources_nature").querySelector(".flat-mind-layout-label")!.textContent).toBe("Nature");
    row("Modifié le").querySelector<HTMLElement>(".flat-mind-layout-label")!.click();
    (Menu as any).last.items.find((i: any) => i.title === "Déplacer vers Pied de note").handler();
    [...m.contentEl.querySelectorAll("button")].find((b) => b.textContent === "Enregistrer")!.click();
    await settle();
    expect(ctx.fm("Sources · 3.md").Layout).toEqual({ Header: ["Name", "sources_nature"], Footer: ["Créé le", "Modifié le"] });
  });
});
