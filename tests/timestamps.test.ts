// @vitest-environment jsdom
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";
// @ts-expect-error script Node sans déclarations de types
import { migrateTimestamps } from "../scripts/migrate-timestamps.mjs";
import { PropertiesView } from "../src/presentation/panel";
import { installDomHelpers } from "./dom";
import { note } from "./fixtures";
import { settle, startPlugin } from "./helpers";

beforeAll(() => installDomHelpers());
afterEach(() => vi.useRealTimers());

const INSTANT = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;
const ON = { rootFolder: "", modules: { explorer: true, types: true, timestamps: true, presentation: true } };
const SEED: Record<string, string> = {
  "Idées · S.md": note(`id: S\nName: Idées\nFields:\n  - { Key: statut, Name: Statut, Type: text }`),
  "Ancienne · 5.md": note(`id: "5"\nName: Ancienne\nModifié le: 2026-01-01T09:00:00Z`, "Corps.\n"),
};

/** Démarre le plugin avec une horloge contrôlée (seule Date est simulée, pas les minuteries). */
async function start(seed = SEED) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-06T10:00:00Z"));
  const ctx = await startPlugin(seed, ON);
  const stamps = ctx.plugin.module("timestamps")!;
  const fm = (path: string) => ctx.app.metadataCache.getFileCache(ctx.file(path)).frontmatter;
  /** Modifie la note à l'instant donné, puis écrit l'historique sans attendre le délai de saisie. */
  const edit = async (path: string, at: string, change: (text: string) => string) => {
    vi.setSystemTime(new Date(at));
    const file = ctx.file(path);
    await ctx.app.vault.modify(file, change(await ctx.app.vault.read(file)));
    await settle();
    await stamps.flushAll();
    await settle();
  };
  return { ...ctx, stamps, fm, edit };
}

describe("TASK-11 historique des modifications dans le frontmatter", () => {
  it("Créé le est posé à la création, en instant UTC, et ne bouge plus", async () => {
    const { plugin, file, fm, edit } = await start();
    const created = await plugin.module("types")!.creator.create({ name: "Entropie", type: file("Idées · S.md"), parents: [], folder: "", stampCreation: true });
    await settle();
    expect(fm(created.path)["Créé le"]).toBe("2026-12-06T10:00:00Z");
    await edit(created.path, "2026-12-06T10:05:30Z", (t) => t + "Une ligne.\n");
    await edit(created.path, "2026-12-06T11:00:00Z", (t) => t.replace("statut: null", "statut: vu"));
    expect(fm(created.path)["Créé le"]).toBe("2026-12-06T10:00:00Z");
  });

  it("Modifié le garde toutes les modifications, du corps et des propriétés, dans l'ordre", async () => {
    const { fm, edit } = await start();
    await edit("Ancienne · 5.md", "2026-12-06T10:01:00Z", (t) => t + "Ajout dans le corps.\n");
    await edit("Ancienne · 5.md", "2026-12-06T10:01:07Z", (t) => t.replace("Name: Ancienne", "Name: Ancienne\nstatut: relue"));
    await edit("Ancienne · 5.md", "2026-12-06T12:30:00Z", (t) => t.replace("relue", "relue deux fois"));
    expect(fm("Ancienne · 5.md")["Modifié le"]).toEqual([
      "2026-01-01T09:00:00Z",
      "2026-12-06T10:01:00Z",
      "2026-12-06T10:01:07Z",
      "2026-12-06T12:30:00Z",
    ]);
    for (const v of fm("Ancienne · 5.md")["Modifié le"]) expect(v).toMatch(INSTANT);
  });

  it("l'écriture de l'historique n'ajoute pas d'entrée ; une valeur seule devient une liste ; Créé le manquant vient du fichier", async () => {
    const { app, file, fm, edit, stamps } = await start();
    await edit("Ancienne · 5.md", "2026-12-06T10:02:00Z", (t) => t + "x\n");
    // L'écriture de l'historique a déclenché un « changed » : rien de nouveau en attente.
    await stamps.flushAll();
    await settle();
    expect(fm("Ancienne · 5.md")["Modifié le"]).toEqual(["2026-01-01T09:00:00Z", "2026-12-06T10:02:00Z"]);
    expect(fm("Ancienne · 5.md")["Créé le"]).toBe(new Date(file("Ancienne · 5.md").stat.ctime).toISOString().replace(/\.\d{3}Z$/, "Z"));
    // Une note sans id, Type ni Période n'est pas une fiche gérée : aucun horodatage.
    await app.vault.create("Libre.md", "Texte libre.\n");
    await edit("Libre.md", "2026-12-06T10:03:00Z", (t) => t + "suite\n");
    expect(app.metadataCache.getFileCache(file("Libre.md"))?.frontmatter).toBeUndefined();
  });

  it("reprise des horodatages locaux à la minute écrits avant TASK-11, rejouable", () => {
    const local = "2026-12-06T11:55";
    const expected = new Date(2026, 11, 6, 11, 55).toISOString().replace(/\.\d{3}Z$/, "Z");
    const seed = {
      "Mao · 56.md": note(`id: "56"\nName: Mao\nCréé le: ${local}\nModifié le:\n  - ${local}\n  - 2026-12-06T10:57:00Z`, "Corps.\n"),
      "Sans · 7.md": note(`id: "7"\nName: Sans`),
    };
    const { files, values } = migrateTimestamps(seed);
    expect(values).toBe(2);
    expect(Object.keys(files)).toEqual(["Mao · 56.md"]);
    expect(files["Mao · 56.md"]).toBe(
      note(`id: "56"\nName: Mao\nCréé le: ${expected}\nModifié le:\n  - ${expected}\n  - 2026-12-06T10:57:00Z`, "Corps.\n"),
    );
    expect(migrateTimestamps({ ...seed, ...files }).values).toBe(0);
  });

  it("les deux champs sont visibles en lecture seule dans le panneau", async () => {
    const { app, plugin, file, edit } = await start();
    await edit("Ancienne · 5.md", "2026-12-06T10:04:00Z", (t) => t + "y\n");
    app.workspace.active = file("Ancienne · 5.md");
    const view = new PropertiesView({ app } as any, plugin.module("presentation")!);
    view.load();
    await view.onOpen();
    const row = (label: string) =>
      [...view.contentEl.querySelectorAll<HTMLElement>(".flat-mind-prop")].find(
        (r) => r.querySelector(".flat-mind-prop-label")?.textContent === label,
      );
    const text = view.contentEl.textContent ?? "";
    expect(text).toContain("Créé le");
    expect(text).toContain("2026-12-06T10:04:00Z (2)");
    const readonly = [...view.contentEl.querySelectorAll(".flat-mind-readonly")].map((e) => e.textContent);
    expect(readonly.some((t) => INSTANT.test(t ?? ""))).toBe(true);
    // Aucun champ de saisie pour ces deux clés.
    for (const label of ["Créé le", "Modifié le"]) {
      expect(row(label), label).toBeTruthy();
      expect(row(label)!.querySelector("input, textarea, select, button")).toBeNull();
    }
  });
});
