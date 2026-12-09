// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { isoWeek, periodOf } from "../src/journal/period";
import { installDomHelpers } from "./dom";
import { note } from "./fixtures";
import { settle, startPlugin } from "./helpers";

beforeAll(() => installDomHelpers());
afterEach(() => vi.useRealTimers());

const F = "Flat Mind";
const J = `${F}/☀️ Journal`;
const T = `${F}/Système/Templates`;
/** Journal seul : ni explorateur, ni types, ni horodatage. */
const SETTINGS = {
  rootFolder: F,
  modules: { explorer: false, identity: false, types: false, presentation: false, timestamps: false, journal: true },
  journal: {
    folder: "☀️ Journal",
    parent: { id: "A", path: `${F}/Journal · A.md` },
    templates: { day: "Système/Templates/Jour", week: "Système/Templates/Semaine", month: "Système/Templates/Mois", year: "Système/Templates/Année" },
  },
};
const SEED: Record<string, string> = {
  [`${F}/Journal · A.md`]: note(`id: A\nName: ☀️ Journal`),
  [`${T}/Jour.md`]: note(`humeur: null`, "## {{title}}\n\nDate : {{date}}\n"),
  [`${T}/Semaine.md`]: note(``, "## Bilan de la {{period}} {{title}}\n"),
  [`${T}/Mois.md`]: note(``, "## Bilan du {{period}} {{title}}\n"),
  [`${T}/Année.md`]: note(``, "## Bilan de l'{{period}} {{title}}\n"),
};

async function start(now = "2026-12-06T09:00:00") {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date(now));
  const ctx = await startPlugin(SEED, SETTINGS);
  const journal = ctx.plugin.module("journal")!;
  const fm = (f: any) => ctx.app.metadataCache.getFileCache(f).frontmatter;
  const journalFiles = () => ctx.app.vault.getMarkdownFiles().filter((f: any) => f.path.startsWith(J + "/"));
  return { ...ctx, journal, fm, journalFiles };
}

describe("TASK-12 jours du journal à plat", () => {
  it("Aujourd'hui crée la note du jour une seule fois depuis son template, puis la rouvre", async () => {
    const { app, journal, fm, journalFiles, plugin } = await start();
    expect(plugin.isEnabled("explorer")).toBe(false);
    const [a, b] = await Promise.all([journal.openToday(), journal.openToday()]);
    await settle();
    const again = await journal.openToday();
    expect(a!.path).toBe(b!.path);
    expect(again!.path).toBe(a!.path);
    expect(journalFiles()).toHaveLength(1);
    expect(a!.path).toMatch(/^Flat Mind\/☀️ Journal\/2026-12-06 · [0-9A-Z]+\.md$/);
    expect(fm(a)).toMatchObject({ Name: "2026-12-06", Période: "Jour", Début: "2026-12-06", Fin: "2026-12-06", humeur: null });
    expect(fm(a).Parents).toEqual(["[[Journal · A|☀️ Journal]]"]);
    expect(await app.vault.read(a)).toContain("## 2026-12-06\n\nDate : 2026-12-06\n");
    expect(app.workspace.getActiveFile()).toBe(a);
  });

  it("Précédent et Suivant visent le jour calendaire voisin et le créent s'il manque", async () => {
    const { journal, fm } = await start("2026-12-31T22:30:00");
    await journal.openToday();
    const next = await journal.navigate(1);
    expect(fm(next).Début).toBe("2027-01-01");
    const back = await journal.navigate(-1);
    expect(fm(back).Début).toBe("2026-12-31");
    const before = await journal.navigate(-1);
    expect(fm(before).Début).toBe("2026-12-30");
  });

  it("la note reste identifiée par sa période après un renommage ; une même date ouvre le même fichier", async () => {
    const { app, journal, journalFiles } = await start();
    const day = (await journal.openToday())!;
    await app.fileManager.renameFile(day, `${J}/Dimanche tranquille · ${day.basename.split(" · ")[1]}.md`);
    await settle();
    const again = await journal.findOrCreate(periodOf("day", { y: 2026, m: 12, d: 6 }));
    expect(again).toBe(day);
    expect(again.path).toContain("Dimanche tranquille");
    expect(journalFiles()).toHaveLength(1);
  });
});

describe("TASK-13 semaine, mois et année", () => {
  it("trois types de période distincts : titre, dates explicites, template propre, une seule note", async () => {
    const { app, journal, fm, journalFiles } = await start();
    const week = (await journal.openCurrent("week"))!;
    const month = (await journal.openCurrent("month"))!;
    const year = (await journal.openCurrent("year"))!;
    await journal.openCurrent("week");
    expect(journalFiles()).toHaveLength(3);
    expect(fm(week)).toMatchObject({ Name: "2026-W49", Période: "Semaine", Début: "2026-11-30", Fin: "2026-12-06" });
    expect(fm(month)).toMatchObject({ Name: "2026-12", Période: "Mois", Début: "2026-12-01", Fin: "2026-12-31" });
    expect(fm(year)).toMatchObject({ Name: "2026", Période: "Année", Début: "2026-01-01", Fin: "2026-12-31" });
    expect(await app.vault.read(week)).toContain("## Bilan de la Semaine 2026-W49");
    expect(await app.vault.read(month)).toContain("## Bilan du Mois 2026-12");
    expect(await app.vault.read(year)).toContain("## Bilan de l'Année 2026");
  });

  it("semaines ISO au changement d'année", () => {
    const week = (y: number, m: number, d: number) => periodOf("week", { y, m, d });
    expect(isoWeek({ y: 2026, m: 12, d: 31 })).toEqual({ year: 2026, week: 53 });
    expect(week(2027, 1, 1).title).toBe("2026-W53");
    expect(week(2027, 1, 3).title).toBe("2026-W53");
    expect(week(2027, 1, 4).title).toBe("2027-W01");
    expect(week(2024, 12, 30).title).toBe("2025-W01");
    expect(week(2021, 1, 3).title).toBe("2020-W53");
    expect(periodOf("month", { y: 2027, m: 1, d: 1 }).title).toBe("2027-01");
  });

  it("la navigation entre semaines crée la semaine voisine, à travers le changement d'année ISO", async () => {
    const { journal, fm } = await start("2027-01-01T09:00:00");
    const w53 = (await journal.openCurrent("week"))!;
    expect(fm(w53).Name).toBe("2026-W53");
    const w01 = await journal.navigate(1);
    expect(fm(w01)).toMatchObject({ Name: "2027-W01", Début: "2027-01-04", Fin: "2027-01-10" });
    const back = await journal.navigate(-1);
    expect(back).toBe(w53);
    const w52 = await journal.navigate(-1);
    expect(fm(w52)).toMatchObject({ Name: "2026-W52", Début: "2026-12-21" });
  });

  it("l'agrégat affiche à l'ouverture des liens calculés vers ses périodes et ses jours, sans rien écrire", async () => {
    const { app, journal } = await start();
    await journal.openToday();
    await journal.findOrCreate(periodOf("day", { y: 2026, m: 12, d: 1 }));
    const month = await journal.findOrCreate(periodOf("month", { y: 2026, m: 12, d: 1 }));
    await settle();
    const before = await app.vault.read(month);
    const el = document.createElement("div");
    (journal as any).renderBar(month, el);
    const links = [...el.querySelectorAll("a")].map((a) => [a.textContent, a.className.replace(" flat-mind-a11y", "")]);
    // Semaines du mois (à créer), puis les jours existants.
    expect(links).toContainEqual(["2026-W49", "flat-mind-missing"]);
    expect(links).toContainEqual(["2026-W53", "flat-mind-missing"]);
    expect(el.querySelector(".flat-mind-journal-days-section summary")!.textContent).toBe("Jours (2)");
    expect(el.querySelector(".flat-mind-journal-days")!.textContent).toBe("12-0112-06");
    expect(await app.vault.read(month)).toBe(before);
  });
});
