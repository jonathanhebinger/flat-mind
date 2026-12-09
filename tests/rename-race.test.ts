import { Notice } from "obsidian";
import { describe, expect, it } from "vitest";
import { note } from "./fixtures";
import { settle, startPlugin } from "./helpers";

const ON = { rootFolder: "", modules: { explorer: true, identity: true } };
const SEED: Record<string, string> = {
  "Alpha · 7.md": note(`id: "7"\nName: Alpha\naliases: [Alpha, Mon surnom]`, "Corps.\n"),
  "Lien · 8.md": note(`id: "8"\nName: Lien\nParents: ["[[Alpha · 7|Alpha]]"]`, "Voir [[Alpha · 7]].\n"),
};

async function start() {
  const ctx = await startPlugin(SEED, ON);
  const setName = (f: any, name: unknown) =>
    ctx.app.fileManager.processFrontMatter(f, (fm: any) => {
      fm.Name = name;
    });
  const fm = (f: any) => ctx.app.metadataCache.getFileCache(f).frontmatter as Record<string, any>;
  const fm2 = (path: string) => fm(ctx.app.vault.getAbstractFileByPath(path));
  /** Retient le premier renommage de fichier jusqu'à `release()`. */
  const holdFirstRename = () => {
    const fileManager = ctx.app.fileManager as any;
    const original = fileManager.renameFile.bind(fileManager);
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    let first = true;
    fileManager.renameFile = async (f: any, path: string) => {
      if (first) {
        first = false;
        await gate;
      }
      return original(f, path);
    };
    return () => release();
  };
  return { ...ctx, setName, fm, fm2, holdFirstRename };
}

describe("TASK-34 éditions successives de Name pendant un renommage", () => {
  it("Alpha → Beta, puis Gamma saisi pendant le premier renommage : fichier, Name et alias finissent sur Gamma, même id", async () => {
    const { app, file, setName, fm, fm2, holdFirstRename } = await start();
    const release = holdFirstRename();
    const alpha = file("Alpha · 7.md");
    await setName(alpha, "Beta");
    await settle(5);
    // Le premier renommage est en attente ; une seconde édition arrive.
    await setName(alpha, "Gamma");
    await settle(5);
    release();
    await settle(60);
    const gamma = file("Gamma · 7.md");
    expect(gamma).toBeTruthy();
    expect(app.vault.getAbstractFileByPath("Beta · 7.md")).toBeNull();
    expect(fm(gamma)).toMatchObject({ id: "7", Name: "Gamma", aliases: ["Gamma", "Mon surnom"] });
    // Liens valides : frontmatter (texte affiché suivi) et corps.
    expect(fm2("Lien · 8.md").Parents).toEqual(["[[Gamma · 7|Gamma]]"]);
    expect(await app.vault.read(file("Lien · 8.md"))).toContain("[[Gamma · 7]]");
    expect(await app.vault.read(gamma)).toContain("Corps.");
  });

  it("une seconde édition invalide pendant le renommage est refusée sans écraser le titre appliqué ; aucune boucle", async () => {
    const { file, setName, fm, holdFirstRename } = await start();
    const release = holdFirstRename();
    const alpha = file("Alpha · 7.md");
    await setName(alpha, "Beta");
    await settle(5);
    await setName(alpha, "Be/ta");
    await settle(5);
    release();
    await settle(60);
    const beta = file("Beta · 7.md");
    expect(fm(beta)).toMatchObject({ Name: "Beta", aliases: ["Beta", "Mon surnom"] });
    expect(Notice.messages.filter((m: string) => m.includes("ne peut pas contenir"))).toHaveLength(1);
  });

  it("un échec d'écriture indique l'état réel ; la commande de reprise termine le renommage", async () => {
    const { app, file, setName, fm, plugin } = await start();
    const fileManager = app.fileManager as any;
    const original = fileManager.renameFile.bind(fileManager);
    fileManager.renameFile = async () => {
      throw new Error("verrouillé");
    };
    const alpha = file("Alpha · 7.md");
    await setName(alpha, "Beta");
    await settle(40);
    expect(file("Alpha · 7.md")).toBeTruthy();
    expect(Notice.messages.at(-1)).toContain("le fichier reste « Alpha · 7.md » et Name vaut « Beta »");
    fileManager.renameFile = original;
    app.workspace.active = alpha;
    const command = (plugin as any).commands.get("identity-rename-from-name");
    expect(command.checkCallback(true)).toBe(true);
    command.checkCallback(false);
    await settle(40);
    expect(fm(file("Beta · 7.md"))).toMatchObject({ Name: "Beta", aliases: ["Beta", "Mon surnom"] });
  });
});
