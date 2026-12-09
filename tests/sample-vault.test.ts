// @vitest-environment jsdom
import { beforeAll, describe, expect, it } from "vitest";
import { planJournal } from "../scripts/migrate-journal.mjs";
import { installDomHelpers } from "./dom";
import { seededApp } from "./fixtures";
import { settle, startPlugin } from "./helpers";
import { loadVault } from "./vault-loader";

/**
 * Régressions sur le coffre d'exemple versionné (tests/vault-sample) : même forme que le coffre
 * personnel (dossier Flat Mind, types hérités, relations inverses et symétriques, plusieurs parents,
 * journal, templates, note hors périmètre). Ces tests tournent partout, coffre personnel absent ou non.
 */
beforeAll(() => installDomHelpers());
const SAMPLE = loadVault("tests/vault-sample");
const ALL = { explorer: true, identity: true, types: true, presentation: true, timestamps: true, journal: true };

describe("TASK-46 coffre d'exemple versionné", () => {
  it("contient le dossier Flat Mind, le journal et une note hors périmètre", () => {
    const paths = Object.keys(SAMPLE);
    expect(paths.filter((p) => p.startsWith("Flat Mind/")).length).toBeGreaterThan(15);
    expect(paths).toContain("Hors périmètre.md");
  });

  it("hiérarchie : plusieurs parents, cohérence parents ⇄ enfants, note masquée, aucune écriture", () => {
    const { app, parents } = seededApp(SAMPLE);
    let writes = 0;
    app.vault.on("modify", () => writes++);
    const h = parents.build();
    expect(h.parentsOf("Flat Mind/Mao · 56.md")).toEqual(["Flat Mind/Philosophie · 10.md", "Flat Mind/Histoire · 11.md"]);
    for (const [path, ps] of h.parents) for (const p of ps) expect(h.childrenOf(p)).toContain(path);
    expect(h.hidden.has("Flat Mind/Brouillon · 22.md")).toBe(true);
    expect(writes).toBe(0);
  });

  it("journal : chaque note est une période reconnue, sans doublon ni conflit", () => {
    const inRoot = Object.fromEntries(
      Object.entries(SAMPLE)
        .filter(([p]) => p.startsWith("Flat Mind/"))
        .map(([p, t]) => [p.slice("Flat Mind/".length), t]),
    );
    const plan = planJournal(inRoot, "☀️ Journal");
    expect([plan.conflicts, plan.clashes, plan.unreadable, plan.moves]).toEqual([[], [], [], []]);
  });

  it("plugin complet sur le coffre : types sans erreur, relations et inverses résolus, rien n'est écrit au chargement", async () => {
    const { app, plugin, file } = await startPlugin(SAMPLE, { rootFolder: "Flat Mind", modules: ALL });
    const writes: string[] = [];
    app.vault.on("modify", (f: any) => writes.push(f.path));
    await settle(20);
    const types = plugin.module("types")!;
    const model = types.registry.current;
    expect([...model.defs.keys()].sort()).toEqual(["Flat Mind/Idées · S.md", "Flat Mind/Personnes · 4.md", "Flat Mind/Podcasts · P.md", "Flat Mind/Sources · 3.md"]);
    for (const path of model.defs.keys()) expect(model.resolveType(path)!.errors, path).toEqual([]);
    const field = (type: string, key: string) => model.resolveType(`Flat Mind/${type}.md`)!.fields.find((f) => f.key === key)!;
    // Héritage : Podcasts reprend les champs et la disposition de Sources.
    expect(model.resolveType("Flat Mind/Podcasts · P.md")!.fields.map((f) => f.key)).toEqual(["sources_nature", "sources_auteurs", "podcasts_episode"]);
    expect(model.resolveType("Flat Mind/Podcasts · P.md")!.layoutOwner?.name).toBe("Sources");
    // Inverses et symétriques : chaque valeur pointe vers une fiche qui la référence en retour.
    expect(field("Sources · 3", "sources_auteurs").inverse).toBe("personnes_oeuvres");
    expect(field("Idées · S", "idees_idees").inverse).toBe("idees_idees");
    const values = (path: string, type: string, key: string) => types.relations.values(file(`Flat Mind/${path}.md`), field(type, key)).map((v) => v.file?.basename);
    expect(values("Ce cours · 4Z", "Sources · 3", "sources_auteurs")).toEqual(["Mao · 56"]);
    expect(values("Mao · 56", "Personnes · 4", "personnes_oeuvres")).toEqual(["Ce cours · 4Z"]);
    expect(values("Entropie · 20", "Idées · S", "idees_idees")).toEqual(["Ordre · 21"]);
    expect(values("Ordre · 21", "Idées · S", "idees_idees")).toEqual(["Entropie · 20"]);
    expect(values("Entropie · 20", "Idées · S", "sources")).toEqual(["Ce cours · 4Z"]);
    // Hors périmètre : ignorée par l'explorateur.
    expect(plugin.notes.inScope("Hors périmètre.md")).toBe(false);
    expect(writes).toEqual([]);
  });
});
