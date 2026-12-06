import { describe, expect, it } from "vitest";
import { parse } from "yaml";
// @ts-expect-error script Node sans déclarations de types
import { migrateVault } from "../scripts/migrate-legacy-types.mjs";
// @ts-expect-error script Node sans déclarations de types
import { migrateLayouts } from "../scripts/migrate-layout.mjs";
import { readValue } from "../src/types/values";
import { note } from "./fixtures";
import { settle, startPlugin } from "./helpers";
import { hasRealVault, loadVault, REAL_VAULT } from "./vault-loader";

const TYPES_ON = { rootFolder: "", modules: { explorer: true, types: true } };

/** Extrait des anciennes notes de type du coffre, dans leur structure historique. */
const LEGACY: Record<string, string> = {
  "Idées · S.md": note(`id: S
Name: 💡 Idées
TypeName: Idée
Fields:
  - id: fld_statut
    Key: statut
    Name: Statut
    Type: select
    Options:
      Values:
        - À creuser
        - En cours
        - Traitée
        - Abandonnée
Relations:
  - id: rel_sources
    Mode: bidirectional
    Authority: left
    Left:
      Type: "[[Idées · S|💡 Idées]]"
      Key: sources
      Name: Sources
      Cardinality: many
    Right:
      Type: "[[Sources · 3|📚 Sources]]"
      Key: sources_idees_liees
      Name: Idées liées
      Cardinality: many
  - id: rel_9c
    Mode: symmetric
    Authority: both
    Endpoint:
      Type: "[[Idées · S|💡 Idées]]"
      Name: Idées liées
      Key: idees_idees
      Cardinality: many
FieldOrder:
  - S:rel_sources:left
  - S:fld_statut
  - S:rel_9c:endpoint
Layout:
  Version: 3
  Header:
    - id: block_1
      Kind: prop
      Token: base:Name
      Format: inline
    - id: block_2
      Kind: prop
      Token: S:fld_statut
      Format: inline
  Footer:
    - id: block_3
      Kind: prop
      Token: S:rel_9c:endpoint
      Format: list`),
  "Sources · 3.md": note(`id: "3"
Name: 📚 Sources
Fields:
  - id: fld_nature
    Key: sources_nature
    Name: Nature
    Type: select
    Options:
      Values: [Livre, Vidéo]
      Multiple: false
Relations:
  - id: rel_auteurs
    Mode: bidirectional
    Authority: left
    Left:
      Type: "[[Sources · 3|📚 Sources]]"
      Key: sources_auteurs
      Name: Auteurs
      Cardinality: many
    Right:
      Type: "[[Personnes · 4|😎 Personnes]]"
      Key: personnes_oeuvres
      Name: Oeuvres
      Cardinality: many
FieldOrder:
  - 3:fld_nature
  - S:rel_sources:right
  - 3:rel_auteurs:left`),
  "Personnes · 4.md": note(`id: "4"\nName: 😎 Personnes\nFields: []\nRelations: []\nFieldOrder:\n  - 3:rel_auteurs:right`),
  "Citations · 52.md": note(`id: "52"
Name: 🗨️ Citations
Fields: []
Relations:
  - id: rel_sources
    Mode: directed
    Authority: left
    Left:
      Type: "[[Citations · 52|🗨️ Citations]]"
      Key: citations_sources
      Name: Sources
      Cardinality: one
    Right:
      Type: "[[Sources · 3|📚 Sources]]"`),
  "Sécurité · 51.md": note(`id: "51"
Name: Sécurité
Type: "[[Idées · S|💡 Idées]]"
statut: À creuser
sources:
  - "[[Cours · 4Z|Cours]]"
idees_idees:
  - "[[Entropie · 5G|Entropie]]"`),
  "Entropie · 5G.md": note(`id: 5G\nName: Entropie\nType: "[[Idées · S|💡 Idées]]"\nidees_idees:\n  - "[[Sécurité · 51|Sécurité]]"`),
  "Isolée · 5X.md": note(`id: 5X\nName: Isolée\nType: "[[Idées · S|💡 Idées]]"\nstatut: null\nidees_idees: []`),
  "Cours · 4Z.md": note(`id: 4Z
Name: Cours
Type: "[[Sources · 3|📚 Sources]]"
sources_nature: Vidéo
sources_auteurs:
  - Mao
sources_idees_liees:
  - "[[Sécurité · 51|Sécurité]]"`),
  "Mao · 56.md": note(`id: "56"\nName: Mao\nType: "[[Personnes · 4|😎 Personnes]]"\naliases:\n  - Mao\npersonnes_oeuvres:\n  - "[[Cours · 4Z|Cours]]"`),
  "Chat · 55.md": note(`id: "55"\nName: Chat\nType: "[[Citations · 52|🗨️ Citations]]"\ncitations_sources:\n  - "[[Cours · 4Z|Cours]]"`, "> Peu importe la couleur du chat\n"),
};

const frontmatter = (text: string) => parse(/^---\n([\s\S]*?)\n---/.exec(text)![1]);
const body = (text: string) => text.replace(/^---\n[\s\S]*?\n---\n/, "");

describe("TASK-25 reprise des types historiques", () => {
  it("les valeurs et réglages passent dans Fields : Statut propose ses quatre choix sans avertissement", async () => {
    const { files, report } = migrateVault(LEGACY);
    expect(report.flatMap((r: any) => r.warnings)).toEqual([]);
    const idees = frontmatter(files["Idées · S.md"]);
    expect(idees.Relations).toBeUndefined();
    expect(idees.FieldOrder).toBeUndefined();
    expect(idees.Fields.find((f: any) => f.Key === "statut")).toEqual({
      Key: "statut",
      Name: "Statut",
      Type: "select",
      Values: ["À creuser", "En cours", "Traitée", "Abandonnée"],
    });
    // Reprise complète : types (TASK-25), puis dispositions (TASK-10).
    const migrated = { ...LEGACY, ...files };
    const { plugin, file } = await startPlugin({ ...migrated, ...migrateLayouts(migrated).files }, TYPES_ON);
    const registry = plugin.module("types")!.registry;
    for (const path of ["Idées · S.md", "Sources · 3.md", "Personnes · 4.md", "Citations · 52.md"]) {
      expect(registry.current.resolveType(path)!.errors, path).toEqual([]);
    }
    const idee = registry.typeOf(file("Sécurité · 51.md")).type!;
    const statut = idee.fields.find((f) => f.key === "statut")!;
    expect(statut.options).toEqual(["À creuser", "En cours", "Traitée", "Abandonnée"]);
    expect(readValue(statut, "À creuser")).toEqual({ state: "ok", value: "À creuser" });
    // Sources : le Multiple: false rangé sous Options n'est pas recopié.
    expect(frontmatter(files["Sources · 3.md"]).Fields[0]).toEqual({ Key: "sources_nature", Name: "Nature", Type: "select", Values: ["Livre", "Vidéo"] });
  });

  it("les relations deviennent des champs relation : clé, cible, cardinalité et inverse ; les valeurs restent résolues", async () => {
    const { files, linked, fiches } = migrateVault(LEGACY);
    const { plugin, file } = await startPlugin({ ...LEGACY, ...files }, TYPES_ON);
    const types = plugin.module("types")!;
    const fieldsOf = (path: string) => types.registry.current.resolveType(path)!.fields;
    const shape = (path: string) => fieldsOf(path).filter((f) => f.kind === "relation").map((f) => [f.key, f.targetPath, f.multiple, f.inverse]);
    expect(shape("Idées · S.md")).toEqual([
      ["sources", "Sources · 3.md", true, "sources_idees_liees"],
      ["idees_idees", "Idées · S.md", true, "idees_idees"],
    ]);
    expect(shape("Sources · 3.md")).toEqual([
      ["sources_idees_liees", "Idées · S.md", true, "sources"],
      ["sources_auteurs", "Personnes · 4.md", true, "personnes_oeuvres"],
    ]);
    expect(shape("Personnes · 4.md")).toEqual([["personnes_oeuvres", "Sources · 3.md", true, "sources_auteurs"]]);
    // Citation vers Sources : sans inverse, cardinalité « one » → un seul lien.
    expect(shape("Citations · 52.md")).toEqual([["citations_sources", "Sources · 3.md", false, null]]);

    // Le champ Source déjà rempli d'une Idée reste renseigné et résolu.
    const sources = fieldsOf("Idées · S.md").find((f) => f.key === "sources")!;
    expect(types.relations.values(file("Sécurité · 51.md"), sources).map((v) => v.file?.path)).toEqual(["Cours · 4Z.md"]);
    // Une valeur en nom simple, résolue autrefois par le nom, devient un lien vers la bonne note.
    expect(linked).toEqual([{ path: "Cours · 4Z.md", key: "sources_auteurs", value: "Mao", link: "[[Mao · 56|Mao]]" }]);
    const auteurs = fieldsOf("Sources · 3.md").find((f) => f.key === "sources_auteurs")!;
    expect(types.relations.values(file("Cours · 4Z.md"), auteurs).map((v) => v.file?.path)).toEqual(["Mao · 56.md"]);
    expect(fiches).toEqual({ unresolved: [], missingInverse: [] });

    // Idées liées symétriques : un lien ajouté d'un côté s'écrit de l'autre.
    const liees = fieldsOf("Idées · S.md").find((f) => f.key === "idees_idees")!;
    await types.relations.addTarget(file("Isolée · 5X.md"), liees, file("Entropie · 5G.md"));
    await settle();
    const entropie = plugin.app.metadataCache.getFileCache(file("Entropie · 5G.md")).frontmatter;
    expect(entropie.idees_idees).toEqual(["[[Sécurité · 51|Sécurité]]", "[[Isolée · 5X|Isolée]]"]);
  });

  it("ordre historique, disposition conservée pour TASK-10, reste des notes intact, reprise rejouable", () => {
    const { files } = migrateVault(LEGACY);
    const idees = frontmatter(files["Idées · S.md"]);
    expect(idees.Fields.map((f: any) => f.Key)).toEqual(["sources", "statut", "idees_idees"]);
    expect(frontmatter(files["Sources · 3.md"]).Fields.map((f: any) => f.Key)).toEqual(["sources_nature", "sources_idees_liees", "sources_auteurs"]);
    expect(idees.Layout).toEqual({
      Version: 3,
      Header: [
        { id: "block_1", Kind: "prop", Token: "base:Name", Format: "inline" },
        { id: "block_2", Kind: "prop", Token: "statut", Format: "inline" },
      ],
      Footer: [{ id: "block_3", Kind: "prop", Token: "idees_idees", Format: "list" }],
    });
    // Les autres clés et le corps ne bougent pas.
    for (const [path, text] of Object.entries(files) as [string, string][]) {
      const before = frontmatter(LEGACY[path]);
      const after = frontmatter(text);
      for (const key of Object.keys(before)) {
        if (["Fields", "Relations", "FieldOrder", "Layout", "sources_auteurs"].includes(key)) continue;
        expect(after[key], `${path} · ${key}`).toEqual(before[key]);
      }
      expect(body(text)).toBe(body(LEGACY[path]));
    }
    expect(Object.keys(files).sort()).toEqual(["Citations · 52.md", "Cours · 4Z.md", "Idées · S.md", "Personnes · 4.md", "Sources · 3.md"]);
    // Rejouée sur le résultat, la reprise ne change plus rien.
    expect(migrateVault({ ...LEGACY, ...files }).files).toEqual({});
  });

  it.skipIf(!hasRealVault)("coffre réel repris en mémoire : types sans erreur, relations et valeurs résolues", async () => {
    const vault = loadVault(REAL_VAULT);
    const { files, report, fiches } = migrateVault(vault);
    expect(report.flatMap((r: any) => r.warnings)).toEqual([]);
    const migrated = { ...vault, ...files };
    const { plugin, file } = await startPlugin({ ...migrated, ...migrateLayouts(migrated).files }, { rootFolder: "Flat Mind", modules: { explorer: true, types: true } });
    const types = plugin.module("types")!;
    const model = types.registry.current;
    for (const path of model.defs.keys()) expect(model.resolveType(path)!.errors, path).toEqual([]);
    const T = (name: string) => `Flat Mind/${name}.md`;
    const field = (type: string, key: string) => model.resolveType(T(type))!.fields.find((f) => f.key === key)!;
    // AC1 : Statut et ses quatre choix, sans avertissement sur les fiches Idée.
    expect(field("Idées · S", "statut").options).toEqual(["À creuser", "En cours", "Traitée", "Abandonnée"]);
    expect(readValue(field("Idées · S", "statut"), "À creuser").state).toBe("ok");
    // AC3 : Citation → Sources sans inverse ; Sources ⇄ Personnes ; Idées liées symétriques.
    expect([field("Citations · 52", "citations_sources").targetPath, field("Citations · 52", "citations_sources").inverse]).toEqual([T("Sources · 3"), null]);
    expect(field("Sources · 3", "sources_auteurs").inverse).toBe("personnes_oeuvres");
    expect(field("Personnes · 4", "personnes_oeuvres").inverse).toBe("sources_auteurs");
    expect([field("Idées · S", "idees_idees").targetPath, field("Idées · S", "idees_idees").inverse]).toEqual([T("Idées · S"), "idees_idees"]);
    // AC2 : le champ Source d'une Idée reste renseigné.
    const securite = file(T("Sécurité ou Surveillance · 51"));
    expect(types.relations.values(securite, field("Idées · S", "sources")).every((v) => v.file)).toBe(true);
    expect(types.relations.values(securite, field("Idées · S", "sources"))).toHaveLength(1);
    // Toutes les valeurs de relation sont des liens résolus, inverses compris.
    expect(fiches.unresolved).toEqual([]);
    expect(fiches.missingInverse).toEqual([]);
  });
});
