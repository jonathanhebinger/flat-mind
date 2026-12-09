// @vitest-environment jsdom
import { Modal } from "obsidian";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { PropertyCells } from "../src/presentation/cells";
import { appendHistory, normalizeHistory } from "../src/timestamps/history";
import { installDomHelpers } from "./dom";
import { note } from "./fixtures";
import { settle, startPlugin } from "./helpers";

beforeAll(() => installDomHelpers());
beforeEach(() => {
  (Modal as any).opened = [];
});

const J = "☀️ Journal";
const SEED: Record<string, string> = {
  "Fiche · 5.md": note(`id: "5"\nName: Fiche\nstatut: ok\nCréé le: "2026-12-01"\nModifié le: ["2026-12-01", "2026-12-03T10:00:00", "2026-12-03", "pas une date", "2026-12-05", "2026-12-01"]`, "Le corps.\n"),
  "Propre · 6.md": note(`id: "6"\nName: Propre\nCréé le: "2026-12-01"\nModifié le: ["2026-12-01", "2026-12-02"]`),
  [`${J}/2026-12-01 · J1.md`]: note(`id: J1\nName: "2026-12-01"\nPériode: Jour\nDébut: "2026-12-01"\nFin: "2026-12-01"`),
  // Note du jour renommée : retrouvée par sa période, pas par son titre.
  [`${J}/Mon mercredi · J3.md`]: note(`id: J3\nName: Mon mercredi\nPériode: Jour\nDébut: "2026-12-03"\nFin: "2026-12-03"`),
};
const modules = (journal: boolean) => ({
  rootFolder: "",
  modules: { explorer: false, identity: false, types: true, presentation: true, timestamps: true, journal },
  journal: { folder: J, parent: null, templates: { day: "", week: "", month: "", year: "" } },
});

async function start(journal = true) {
  const ctx = await startPlugin(SEED, modules(journal));
  const fm = (p: string) => ctx.app.metadataCache.getFileCache(ctx.file(p))?.frontmatter as Record<string, any>;
  const render = (path: string, detailed = true) => {
    const cell = document.body.createDiv();
    new PropertyCells(ctx.plugin.module("presentation")!, ctx.file(path)).modified(cell, detailed);
    return cell;
  };
  return { ...ctx, fm, render };
}

describe("TASK-50 une date par jour, reliée à la note du journal", () => {
  it("appendHistory : au plus une date par jour, à sa place chronologique ; anciennes valeurs et valeurs illisibles conservées", () => {
    expect(appendHistory(["2026-12-06"], ["2026-12-06", "2026-12-06"])).toEqual(["2026-12-06"]);
    expect(appendHistory(["2026-12-06T10:00:00"], ["2026-12-06"])).toEqual(["2026-12-06T10:00:00"]);
    expect(appendHistory(["2026-12-06"], ["2026-12-07"])).toEqual(["2026-12-06", "2026-12-07"]);
    // Écriture différée reprise après un jour plus récent : insérée à sa place.
    expect(appendHistory(["2026-12-01", "2026-12-08"], ["2026-12-05"])).toEqual(["2026-12-01", "2026-12-05", "2026-12-08"]);
    expect(appendHistory("2026-12-01", ["2026-12-02"])).toEqual(["2026-12-01", "2026-12-02"]);
    expect(appendHistory(["illisible"], ["2026-12-02"])).toEqual(["illisible", "2026-12-02"]);
  });

  it("normalizeHistory : une date par jour, dans l'ordre, illisibles conservées à la fin ; réexécutable", () => {
    const n = normalizeHistory(["2026-12-05", "2026-12-01", "2026-12-03T10:00:00", "2026-12-03", "pas une date", "2026-12-01"]);
    expect(n).toEqual({ value: ["2026-12-01", "2026-12-03", "2026-12-05", "pas une date"], changed: true, unreadable: ["pas une date"] });
    expect(normalizeHistory(n.value).changed).toBe(false);
    expect(normalizeHistory("2026-12-01").changed).toBe(false);
  });

  it("éditions répétées le même jour : une seule date et aucune écriture supplémentaire", async () => {
    const { app, fm, file, plugin } = await start();
    const writes: string[] = [];
    app.vault.on("modify", (f: any) => writes.push(f.path));
    const ts = plugin.module("timestamps")!;
    ts.observe("Propre · 6.md", "2026-12-02");
    ts.observe("Propre · 6.md", "2026-12-02");
    await ts.flushAll();
    await settle(10);
    expect(fm("Propre · 6.md")["Modifié le"]).toEqual(["2026-12-01", "2026-12-02"]);
    expect(writes).toEqual([]);
    ts.observe("Propre · 6.md", "2026-12-03");
    await ts.flushAll();
    await settle(10);
    expect(fm("Propre · 6.md")["Modifié le"]).toEqual(["2026-12-01", "2026-12-02", "2026-12-03"]);
    expect(file("Propre · 6.md")).toBeTruthy();
  });

  it("reprise : normalise les doublons de toutes les fiches, garde corps et propriétés, signale l'illisible ; relancée, ne change rien", async () => {
    const { app, fm, file, plugin } = await start();
    const ts = plugin.module("timestamps")!;
    const first = await ts.normalizeAll(false);
    expect(first.changed).toEqual(["Fiche · 5.md"]);
    expect(first.unreadable).toEqual(["Fiche · 5.md : pas une date"]);
    expect(fm("Fiche · 5.md")["Modifié le"]).toEqual(["2026-12-01", "2026-12-03", "2026-12-05", "pas une date"]);
    expect(fm("Fiche · 5.md").statut).toBe("ok");
    expect(fm("Fiche · 5.md")["Créé le"]).toBe("2026-12-01");
    expect(await app.vault.read(file("Fiche · 5.md"))).toContain("Le corps.\n");
    const second = await ts.normalizeAll(false);
    expect(second.changed).toEqual([]);
  });

  it("affichage : une fois par jour, chaque date ouvre sa note du jour (même renommée) ; sans note, la date reste lisible et la création est explicite", async () => {
    const { app, render, plugin } = await start();
    const files = () => app.vault.getMarkdownFiles().length;
    const before = files();
    const cell = render("Fiche · 5.md");
    // Dernière modification, puis le nombre de jours distincts.
    expect(cell.querySelector("summary")!.textContent).toBe("2026-12-05 (3)");
    const items = [...cell.querySelectorAll("li")].map((li) => li.textContent);
    expect(items).toEqual(["2026-12-05", "2026-12-03", "2026-12-01", "pas une date (illisible)"]);
    const links = [...cell.querySelectorAll<HTMLAnchorElement>("a.flat-mind-date-link")].map((a) => a.textContent);
    expect(links).toEqual(["2026-12-03", "2026-12-01"]);
    // L'affichage n'a rien créé ni écrit.
    expect(files()).toBe(before);
    cell.querySelector<HTMLAnchorElement>('a[aria-label="Ouvrir le journal du 2026-12-03"]')!.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await settle();
    expect(app.workspace.getActiveFile()!.path).toBe(`${J}/Mon mercredi · J3.md`);
    // Date sans note : bouton explicite, qui crée la journée par le parcours habituel.
    const create = cell.querySelectorAll<HTMLElement>('[aria-label="Ouvrir ou créer le journal du 2026-12-05"]');
    expect(create.length).toBeGreaterThan(0);
    create[0].click();
    await settle(20);
    expect(files()).toBe(before + 1);
    expect(app.workspace.getActiveFile()!.path).toMatch(new RegExp(`^${J}/2026-12-05 · `));
    expect(plugin.isEnabled("journal")).toBe(true);
    cell.remove();
  });

  it("Journal désactivé : les dates déjà reliées restent ouvrables, sans bouton de création", async () => {
    const { render } = await start(false);
    const cell = render("Fiche · 5.md", false);
    expect(cell.textContent).toBe("2026-12-05");
    expect(cell.querySelector(".flat-mind-date-create")).toBeNull();
    const full = render("Fiche · 5.md");
    expect([...full.querySelectorAll("a.flat-mind-date-link")].map((a) => a.textContent)).toEqual(["2026-12-03", "2026-12-01"]);
    expect(full.querySelector(".flat-mind-date-create")).toBeNull();
    full.remove();
    cell.remove();
  });
});
