// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { periodOf } from "../src/journal/period";
import { installDomHelpers } from "./dom";
import { settle, startPlugin } from "./helpers";

beforeAll(() => installDomHelpers());
afterEach(() => vi.useRealTimers());

const SETTINGS = {
  rootFolder: "",
  modules: { explorer: false, identity: false, types: false, presentation: false, timestamps: false, journal: true },
  journal: { folder: "☀️ Journal", parent: null, templates: { day: "", week: "", month: "", year: "" } },
};

describe("TASK-43 jours repliés dans les agrégats du journal", () => {
  it("une année de 40 jours : liste repliée avec son nombre, navigation visible, dépliage au clavier conservé, rien n'est écrit", async () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-06T09:00:00"));
    const { app, plugin } = await startPlugin({}, SETTINGS);
    const journal = plugin.module("journal")!;
    for (let i = 0; i < 40; i++) await journal.findOrCreate(periodOf("day", { y: 2026, m: 1 + (i % 12), d: 1 + Math.floor(i / 12) }));
    const year = await journal.findOrCreate(periodOf("year", { y: 2026, m: 1, d: 1 }));
    await settle();
    const contents = new Map<string, string>();
    for (const f of app.vault.getMarkdownFiles()) contents.set(f.path, await app.vault.read(f));

    const render = () => {
      const el = document.createElement("div");
      document.body.appendChild(el);
      (journal as any).renderBar(year, el);
      return el;
    };
    let el = render();
    const details = el.querySelector<HTMLDetailsElement>("details.flat-mind-journal-days-section")!;
    expect(details.open).toBe(false);
    expect(details.querySelector("summary")!.textContent).toBe("Jours (40)");
    // Navigation, périodes englobantes et sous-périodes (mois) restent hors de la section repliée.
    expect(el.querySelectorAll(".flat-mind-journal-nav [role=button]")).toHaveLength(2);
    const months = [...el.querySelectorAll(".flat-mind-journal-children a")].map((a) => a.textContent);
    expect(months).toHaveLength(12);
    expect(details.contains(el.querySelector(".flat-mind-journal-children"))).toBe(false);

    // Le résumé est natif, donc atteignable par Tab et activable au clavier ; l'état ouvert survit au rendu suivant.
    details.open = true;
    details.dispatchEvent(new Event("toggle"));
    el.remove();
    el = render();
    const reopened = el.querySelector<HTMLDetailsElement>("details.flat-mind-journal-days-section")!;
    expect(reopened.open).toBe(true);
    const days = [...reopened.querySelectorAll<HTMLAnchorElement>(".flat-mind-journal-days a")];
    expect(days).toHaveLength(40);
    expect(days.every((a) => a.classList.contains("internal-link"))).toBe(true);

    // Un jour s'ouvre sur sa fiche existante, au clavier.
    days[0].dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    await settle(10);
    expect(app.workspace.getActiveFile()!.path).toMatch(/^☀️ Journal\/2026-01-01 · /);
    // Un mois manquant se crée toujours depuis la liste des sous-périodes.
    const before = app.vault.getMarkdownFiles().length;
    el.querySelector<HTMLAnchorElement>(".flat-mind-journal-children a.flat-mind-missing")!.click();
    await settle(10);
    expect(app.vault.getMarkdownFiles().length).toBe(before + 1);
    // L'affichage seul n'a rien modifié.
    for (const [path, content] of contents) expect(await app.vault.read(app.vault.getAbstractFileByPath(path) as any)).toBe(content);
    el.remove();
  });
});
