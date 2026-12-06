// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
// @ts-expect-error script Node sans déclarations de types
import { migrateTimestamps } from "../scripts/migrate-timestamps.mjs";
import { headerEntries, renderHeader } from "../src/presentation/header";
import { PropertiesView } from "../src/presentation/panel";
import { installDomHelpers } from "./dom";
import { note } from "./fixtures";
import { settle, startPlugin } from "./helpers";

beforeAll(() => installDomHelpers());
afterEach(() => vi.useRealTimers());

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const ON = { rootFolder: "", modules: { explorer: true, types: true, timestamps: true, presentation: true } };
const SEED: Record<string, string> = {
  "Idées · S.md": note(`id: S\nName: Idées\nHeader: [Créé le, Modifié le]\nFields:\n  - { Key: statut, Name: Statut, Type: text }`),
  "Ancienne · 5.md": note(`id: "5"\nName: Ancienne\nModifié le: 2026-01-01`, "Corps.\n"),
};

/** Instant à l'heure locale donnée : les tests ne dépendent pas du fuseau de la machine. */
const local = (y: number, m: number, d: number, h = 0, min = 0, s = 0) => new Date(y, m - 1, d, h, min, s);
const pad = (n: number) => String(n).padStart(2, "0");
const localDay = (at: Date) => `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}`;

/** Démarre le plugin avec une horloge contrôlée (seule Date est simulée, pas les minuteries). */
async function start(seed = SEED) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(local(2026, 12, 6, 11, 0));
  const ctx = await startPlugin(seed, ON);
  const stamps = ctx.plugin.module("timestamps")!;
  const fm = (path: string) => ctx.app.metadataCache.getFileCache(ctx.file(path)).frontmatter;
  /** Modifie la note au moment donné, puis écrit l'historique sans attendre le délai de saisie. */
  const edit = async (path: string, at: Date, change: (text: string) => string, flush = true) => {
    vi.setSystemTime(at);
    const file = ctx.file(path);
    await ctx.app.vault.modify(file, change(await ctx.app.vault.read(file)));
    await settle();
    if (!flush) return;
    await stamps.flushAll();
    await settle();
  };
  return { ...ctx, stamps, fm, edit };
}

describe("TASK-27 dates de création et de modification", () => {
  it("Créé le est la date civile de création et ne bouge plus", async () => {
    const { plugin, file, fm, edit } = await start();
    const created = await plugin.module("types")!.creator.create({ name: "Entropie", type: file("Idées · S.md"), parents: [], folder: "", stampCreation: true });
    await settle();
    expect(fm(created.path)["Créé le"]).toBe("2026-12-06");
    await edit(created.path, local(2026, 12, 6, 11, 5, 30), (t) => t + "Une ligne.\n");
    await edit(created.path, local(2026, 12, 8, 9, 0), (t) => t.replace("statut: null", "statut: vu"));
    expect(fm(created.path)["Créé le"]).toBe("2026-12-06");
    expect(fm(created.path)["Modifié le"]).toEqual(["2026-12-06", "2026-12-08"]);
  });

  it("Modifié le garde une entrée par modification, même le même jour, et change de jour à minuit local", async () => {
    const { fm, edit } = await start();
    await edit("Ancienne · 5.md", local(2026, 12, 6, 10, 1), (t) => t + "Ajout dans le corps.\n");
    await edit("Ancienne · 5.md", local(2026, 12, 6, 10, 1, 7), (t) => t.replace("Name: Ancienne", "Name: Ancienne\nstatut: relue"));
    // Deux modifications avant l'écriture différée : chacune garde son entrée.
    await edit("Ancienne · 5.md", local(2026, 12, 6, 23, 59, 59), (t) => t.replace("relue", "relue deux fois"), false);
    await edit("Ancienne · 5.md", local(2026, 12, 7, 0, 0, 1), (t) => t + "Après minuit.\n");
    expect(fm("Ancienne · 5.md")["Modifié le"]).toEqual(["2026-01-01", "2026-12-06", "2026-12-06", "2026-12-06", "2026-12-07"]);
    for (const v of fm("Ancienne · 5.md")["Modifié le"]) expect(v).toMatch(DAY);
  });

  it("l'écriture de l'historique n'ajoute pas d'entrée ; une valeur seule devient une liste ; Créé le manquant vient du fichier", async () => {
    const { app, file, fm, edit, stamps } = await start();
    await edit("Ancienne · 5.md", local(2026, 12, 6, 10, 2), (t) => t + "x\n");
    // L'écriture de l'historique a déclenché un « changed » : rien de nouveau en attente.
    await stamps.flushAll();
    await settle();
    expect(fm("Ancienne · 5.md")["Modifié le"]).toEqual(["2026-01-01", "2026-12-06"]);
    expect(fm("Ancienne · 5.md")["Créé le"]).toBe(localDay(new Date(file("Ancienne · 5.md").stat.ctime)));
    // Une note sans id, Type ni Période n'est pas une fiche gérée : aucun horodatage.
    await app.vault.create("Libre.md", "Texte libre.\n");
    await edit("Libre.md", local(2026, 12, 6, 10, 3), (t) => t + "suite\n");
    expect(app.metadataCache.getFileCache(file("Libre.md"))?.frontmatter).toBeUndefined();
  });

  it("reprise des instants UTC et des dates-heures locales vers le jour civil, rejouable", () => {
    const body = "Corps.\n";
    const before = note(
      `id: "56"\nName: Mao\nCréé le: 2026-12-05T23:30:00Z\nlu_le: 2026-12-05T23:30\nModifié le:\n  - 2026-12-05T23:55\n  - 2026-12-05T23:30:00Z\n  - 2026-12-06T03:00:00Z\n  - 2026-12-06\n  - 2026-12-06T09:00:00Z`,
      body,
    );
    const seed = { "Mao · 56.md": before, "Sans · 7.md": note(`id: "7"\nName: Sans`) };
    const paris = migrateTimestamps(seed, "Europe/Paris");
    expect(paris.values).toBe(5);
    expect(Object.keys(paris.files)).toEqual(["Mao · 56.md"]);
    // Le champ personnalisé lu_le (datetime) n'est pas touché ; ordre et nombre d'entrées gardés.
    expect(paris.files["Mao · 56.md"]).toBe(
      note(`id: "56"\nName: Mao\nCréé le: 2026-12-06\nlu_le: 2026-12-05T23:30\nModifié le:\n  - 2026-12-05\n  - 2026-12-06\n  - 2026-12-06\n  - 2026-12-06\n  - 2026-12-06`, body),
    );
    expect(migrateTimestamps({ ...seed, ...paris.files }, "Europe/Paris").values).toBe(0);
    // Près de minuit, le jour dépend du fuseau : 23:30 UTC et 03:00 UTC sont encore le 5 à New York.
    const ny = migrateTimestamps(seed, "America/New_York");
    expect(ny.files["Mao · 56.md"]).toContain("Créé le: 2026-12-05\n");
    expect(ny.files["Mao · 56.md"]).toContain("  - 2026-12-05\n  - 2026-12-05\n  - 2026-12-05\n  - 2026-12-06\n  - 2026-12-06\n");
  });

  it("le panneau et l'en-tête de la note affichent les dates seules, en lecture seule", async () => {
    const seed = { ...SEED, "Ancienne · 5.md": note(`id: "5"\nName: Ancienne\nType: "[[Idées · S]]"\nCréé le: 2026-01-01T09:00:00Z\nModifié le: 2026-01-01T09:00:00Z`, "Corps.\n") };
    const { app, plugin, file, edit } = await start(seed);
    await edit("Ancienne · 5.md", local(2026, 12, 6, 10, 4), (t) => t + "y\n");
    app.workspace.active = file("Ancienne · 5.md");
    const view = new PropertiesView({ app } as any, plugin.module("presentation")!);
    view.load();
    await view.onOpen();
    const row = (label: string) =>
      [...view.contentEl.querySelectorAll<HTMLElement>(".flat-mind-prop")].find(
        (r) => r.querySelector(".flat-mind-prop-label")?.textContent === label,
      );
    const oldDay = localDay(new Date("2026-01-01T09:00:00Z"));
    expect(row("Créé le")!.querySelector(".flat-mind-prop-value")!.textContent).toBe(oldDay);
    expect(row("Modifié le")!.querySelector("summary")!.textContent).toBe("2026-12-06 (2)");
    expect([...row("Modifié le")!.querySelectorAll("li")].map((li) => li.textContent)).toEqual(["2026-12-06", oldDay]);
    // Aucun champ de saisie pour ces deux clés.
    for (const label of ["Créé le", "Modifié le"]) expect(row(label)!.querySelector("input, textarea, select, button")).toBeNull();

    const type = plugin.module("types")!.registry.typeOf(file("Ancienne · 5.md")).type!;
    const el = document.createElement("div");
    renderHeader(app, plugin.module("presentation")!.notes, el, file("Ancienne · 5.md"), headerEntries(type), () => {});
    expect([...el.querySelectorAll(".flat-mind-header-value")].map((v) => v.textContent)).toEqual([oldDay, "2026-12-06"]);
  });
});
