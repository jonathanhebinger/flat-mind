import { Notice } from "obsidian";
import { describe, expect, it } from "vitest";
import { note } from "./fixtures";
import { settle, startPlugin } from "./helpers";

const ON = { rootFolder: "", modules: { explorer: true, types: true } };
const SEED: Record<string, string> = {
  "Citations · 52.md": note(`id: "52"
Name: Citations
Fields:
  - { Key: citations_auteurs, Name: Auteurs, Type: relation, Multiple: true, Target: "[[Personnes · 4]]" }`),
  "Personnes · 4.md": note(`id: "4"\nName: Personnes\nFields: []`),
  "Racine · R.md": note(`id: R\nName: Racine`),
  "Mao · 56.md": note(`id: "56"\nName: Mao\nType: "[[Personnes · 4]]"`),
  "Ray · 54.md": note(`id: "54"\nName: Ray\nType: "[[Personnes · 4]]"`),
  "Chat · 55.md": note(
    `id: "55"\nName: Chat\nType: "[[Citations · 52]]"\nParents: ["[[Mao · 56]]", "[[Racine · R]]"]\ncitations_auteurs: ["[[Mao · 56|Mao]]"]\nautre: garde`,
    "Le corps de Chat.\n",
  ),
};

/** Contenu du coffre simulé, pour un « redémarrage » sur les mêmes fichiers. */
const snapshot = (app: any): Record<string, string> => Object.fromEntries([...app.vault.files].map(([p, e]: any) => [p, e.content]));

/** Supprime Mao alors que l'écriture de Chat échoue : deux nettoyages restent en attente. */
async function failedCleanup() {
  const ctx = await startPlugin(SEED, ON);
  const vault = ctx.app.vault as any;
  vault.failWrites.add("Chat · 55.md");
  await ctx.app.vault.delete(ctx.file("Mao · 56.md"));
  await settle(40);
  vault.failWrites.clear();
  return ctx;
}

async function restart(ctx: any, settings?: any) {
  const data = { ...(ctx.plugin as any).data, ...settings };
  return startPlugin(snapshot(ctx.app), data);
}

describe("TASK-36 reprise des nettoyages de liens après redémarrage", () => {
  it("les nettoyages en échec survivent au redémarrage ; la relance les termine et préserve les nouveaux liens", async () => {
    const first = await failedCleanup();
    expect(first.plugin.references.pendingCount).toBe(2);
    expect((first.plugin as any).data.pendingCleanups).toHaveLength(2);
    // Les réglages restent lisibles et inchangés à côté.
    expect((first.plugin as any).data.modules.types).toBe(true);

    const second = await restart(first);
    const refs = second.plugin.references;
    expect(refs.pendingCount).toBe(2);
    expect(Notice.messages.some((m: string) => m.startsWith("2 nettoyage(s) de liens"))).toBe(true);
    // Entre-temps, un nouveau lien valide est ajouté à la relation.
    await second.app.fileManager.processFrontMatter(second.file("Chat · 55.md"), (fm: any) => {
      fm.citations_auteurs = [...fm.citations_auteurs, "[[Ray · 54]]"];
    });
    await settle();
    await refs.retry();
    await settle();
    const fm = second.app.metadataCache.getFileCache(second.file("Chat · 55.md")).frontmatter;
    expect(fm).toMatchObject({ Parents: ["[[Racine · R]]"], citations_auteurs: ["[[Ray · 54]]"], autre: "garde" });
    expect((await second.app.vault.read(second.file("Chat · 55.md"))).endsWith("Le corps de Chat.\n")).toBe(true);
    expect(refs.pendingCount).toBe(0);
    expect((second.plugin as any).data.pendingCleanups).toEqual([]);
    // Relancer encore : rien à faire, rien d'écrit.
    const before = await second.app.vault.read(second.file("Chat · 55.md"));
    await refs.retry();
    expect(Notice.messages.at(-1)).toBe("Aucun lien en attente de nettoyage.");
    expect(await second.app.vault.read(second.file("Chat · 55.md"))).toBe(before);
  });

  it("une fiche restaurée garde ses liens ; un échec répété reste en attente et est signalé", async () => {
    const first = await failedCleanup();
    const second = await restart(first);
    await second.app.vault.create("Mao · 56.md", note(`id: "56"\nName: Mao\nType: "[[Personnes · 4]]"`));
    await settle();
    const vault = second.app.vault as any;
    vault.failWrites.add("Chat · 55.md");
    await second.plugin.references.retry();
    expect(Notice.messages.at(-1)).toContain("non retirés dans :\nChat");
    expect(second.plugin.references.pendingCount).toBe(2);
    vault.failWrites.clear();
    await second.plugin.references.retry();
    await settle();
    const fm = second.app.metadataCache.getFileCache(second.file("Chat · 55.md")).frontmatter;
    expect(fm).toMatchObject({ Parents: ["[[Mao · 56]]", "[[Racine · R]]"], citations_auteurs: ["[[Mao · 56|Mao]]"] });
    expect(second.plugin.references.pendingCount).toBe(0);
  });

  it("après un changement de dossier, la reprise n'écrit que dans le périmètre actif", async () => {
    const first = await failedCleanup();
    // Chat passe dans un dossier puis le périmètre se restreint à un autre dossier.
    const files = snapshot(first.app);
    files["Archives/Chat · 55.md"] = files["Chat · 55.md"];
    delete files["Chat · 55.md"];
    files["Actif/Racine · R.md"] = files["Racine · R.md"];
    const data = { ...(first.plugin as any).data, rootFolder: "Actif" };
    data.pendingCleanups = data.pendingCleanups.map((p: any) => ({ ...p, source: "Archives/Chat · 55.md" }));
    const second = await startPlugin(files, data);
    const before = await second.app.vault.read(second.file("Archives/Chat · 55.md"));
    await second.plugin.references.retry();
    expect(await second.app.vault.read(second.file("Archives/Chat · 55.md"))).toBe(before);
    expect(Notice.messages.at(-1)).toContain("Hors du dossier Flat Mind, non modifiées : Chat · 55.md");
    expect(second.plugin.references.pendingCount).toBe(2);
  });
});
