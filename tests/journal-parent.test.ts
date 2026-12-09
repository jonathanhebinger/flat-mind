// @vitest-environment jsdom
import { Modal } from "obsidian";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { renderJournalSettings } from "../src/journal/settings";
import { mergeSettings } from "../src/settings";
import { installDomHelpers } from "./dom";
import { note } from "./fixtures";
import { settle, startPlugin } from "./helpers";

beforeAll(() => installDomHelpers());
beforeEach(() => {
  (Modal as any).opened = [];
});
afterEach(() => vi.useRealTimers());

const F = "Flat Mind";
const SEED: Record<string, string> = {
  [`${F}/☀️ Journal/2026-12-01 · J1.md`]: note(`id: J1\nName: 2026-12-01\nPériode: Jour\nDébut: 2026-12-01\nFin: 2026-12-01`),
  [`${F}/Racines/☀️ Journal · A.md`]: note(`id: A\nName: ☀️ Journal`),
  [`${F}/Archives/☀️ Journal · B.md`]: note(`id: B\nName: ☀️ Journal`),
  [`${F}/Sans id.md`]: note(`Name: Sans id`),
};
const settings = (parent: unknown, folder = "Journal") => ({
  rootFolder: F,
  modules: { explorer: false, identity: false, types: false, presentation: false, timestamps: false, journal: true },
  journal: { folder, parent, templates: { day: "", week: "", month: "", year: "" } },
});

async function start(parent: unknown, folder?: string) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-06T09:00:00"));
  const ctx = await startPlugin(SEED, settings(parent, folder));
  const journal = ctx.plugin.module("journal")!;
  const fm = (f: any) => ctx.app.metadataCache.getFileCache(f).frontmatter;
  const paths = () => ctx.app.vault.getMarkdownFiles().map((f: any) => f.path).sort();
  return { ...ctx, journal, fm, paths };
}

/** Réglages du journal rendus dans un conteneur ; `redraw` les redessine. */
function panel(plugin: any) {
  const el = document.createElement("div");
  const draw = () => {
    el.empty();
    renderJournalSettings(el, plugin, draw);
  };
  draw();
  const setting = (name: string) => [...el.querySelectorAll<HTMLElement>(".setting-item")].find((s) => s.querySelector(".setting-item-name")?.textContent === name)!;
  const desc = (name: string) => setting(name).querySelector(".setting-item-description")!.textContent;
  const button = (name: string, text: string) => [...setting(name).querySelectorAll("button")].find((b) => b.textContent === text)!;
  return { el, setting, desc, button };
}

describe("TASK-42 journal rattaché à son dossier et à sa note parente explicite", () => {
  it("dossier ☀️ Journal et parent choisis dans les réglages : Aujourd'hui crée la fiche là avec Parents, puis la rouvre", async () => {
    const { plugin, journal, fm, paths, app } = await start(null);
    const before = paths();
    const ui = panel(plugin);
    // Deux réglages distincts ; l'ancien dossier « Journal » est signalé absent.
    expect(ui.desc("Dossier du journal")).toContain("Dossier absent : Flat Mind/Journal");
    expect(ui.desc("Note parente du journal")).toBe("Aucune : les notes de période sont créées sans parent.");
    // Choix du dossier existant dans la liste des dossiers du périmètre.
    ui.button("Dossier du journal", "Choisir…").click();
    const folders = (Modal as any).opened.at(-1);
    expect(folders.getItems()).toEqual(["☀️ Journal", "Archives", "Racines"]);
    folders.choose("☀️ Journal");
    await settle();
    expect(plugin.settings.journal.folder).toBe("☀️ Journal");
    expect(ui.desc("Dossier du journal")).toContain("Dossier existant : Flat Mind/☀️ Journal");
    // Choix du parent parmi deux homonymes.
    ui.button("Note parente du journal", "Choisir…").click();
    (Modal as any).opened.at(-1).choose(app.vault.getAbstractFileByPath(`${F}/Racines/☀️ Journal · A.md`));
    await settle(5);
    expect(plugin.settings.journal.parent).toEqual({ id: "A", path: `${F}/Racines/☀️ Journal · A.md` });
    expect(ui.desc("Note parente du journal")).toBe(`☀️ Journal (${F}/Racines/☀️ Journal · A.md). Les nouvelles notes de période reçoivent ce parent.`);
    // Rien n'a été déplacé ni créé par les réglages.
    expect(paths()).toEqual(before);

    const day = (await journal.openToday())!;
    expect(day.path).toMatch(/^Flat Mind\/☀️ Journal\/2026-12-06 · [0-9A-Z]+\.md$/);
    expect(fm(day).Parents).toEqual(["[[☀️ Journal · A|☀️ Journal]]"]);
    expect((await journal.openToday())!.path).toBe(day.path);
    // Le jour déjà présent dans le dossier n'a pas bougé.
    expect(paths()).toContain(`${F}/☀️ Journal/2026-12-01 · J1.md`);
  });

  it("le parent choisi reste le bon après un renommage, malgré un homonyme", async () => {
    const { app, journal, fm } = await start({ id: "A", path: `${F}/Racines/☀️ Journal · A.md` }, "☀️ Journal");
    await app.fileManager.renameFile(app.vault.getAbstractFileByPath(`${F}/Racines/☀️ Journal · A.md`), `${F}/Racines/Mon journal · A.md`);
    await settle();
    const day = (await journal.openToday())!;
    expect(fm(day).Parents).toEqual(["[[Mon journal · A|☀️ Journal]]"]);
  });

  it("sans parent configuré, le journal fonctionne sans lien Parents (aucun parent deviné par le nom)", async () => {
    const { journal, fm, plugin } = await start(null, "☀️ Journal");
    const day = (await journal.openToday())!;
    expect(fm(day).Parents).toBeUndefined();
    // Deux notes portent le nom du dossier : aucune suggestion automatique.
    expect(panel(plugin).setting("Note parente du journal").textContent).not.toContain("Utiliser");
  });

  it("une note sans id se choisit par son chemin ; un parent disparu est signalé ; Retirer efface le choix", async () => {
    const { app, plugin, journal, fm } = await start({ id: "", path: `${F}/Sans id.md` }, "☀️ Journal");
    expect(fm((await journal.openToday())!).Parents).toEqual(["[[Sans id]]"]);
    await app.vault.delete(app.vault.getAbstractFileByPath(`${F}/Sans id.md`));
    await settle();
    const ui = panel(plugin);
    expect(ui.desc("Note parente du journal")).toBe(`Note parente introuvable (${F}/Sans id.md) : les nouvelles notes de période sont créées sans parent.`);
    ui.button("Note parente du journal", "Retirer").click();
    await settle();
    expect(plugin.settings.journal.parent).toBeNull();
  });

  it("anciens réglages sans parent : chargés avec parent null", () => {
    expect(mergeSettings({ journal: { folder: "Journal" } } as any).journal.parent).toBeNull();
  });
});
