// @vitest-environment jsdom
import { App } from "obsidian";
import { afterEach, describe, expect, it, vi } from "vitest";
import { note } from "./fixtures";
import { settle, startPlugin } from "./helpers";

afterEach(() => vi.useRealTimers());

const ON = { rootFolder: "", modules: { explorer: true, timestamps: true } };
const SEED: Record<string, string> = {
  "Ancienne · 5.md": note(`id: "5"\nName: Ancienne\nCréé le: 2026-12-01\nModifié le: [2026-12-01]`, "Corps.\n"),
};
const local = (y: number, m: number, d: number, h = 0) => new Date(y, m - 1, d, h);

async function start(seed = SEED, keepLocalStorage = false) {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(local(2026, 12, 9, 10));
  const ctx = await startPlugin(seed, ON, { keepLocalStorage });
  const history = () => ctx.app.metadataCache.getFileCache(ctx.file("Ancienne · 5.md")).frontmatter["Modifié le"];
  const modify = async (text: string) => {
    const f = ctx.file("Ancienne · 5.md");
    await ctx.app.vault.modify(f, (await ctx.app.vault.read(f)) + text);
    await settle();
  };
  return { ...ctx, history, modify };
}

const hide = (state: "hidden" | "visible" = "hidden") => {
  Object.defineProperty(document, "visibilityState", { configurable: true, get: () => state });
  document.dispatchEvent(new Event("visibilitychange"));
};

const snapshot = (app: any): Record<string, string> => Object.fromEntries([...app.vault.files].map(([p, e]: any) => [p, e.content]));

describe("TASK-37 historique et mise en arrière-plan", () => {
  it("passer en arrière-plan avant le délai écrit tout de suite les modifications observées, une entrée chacune", async () => {
    const { history, modify } = await start();
    await modify("Un.\n");
    await modify("Deux.\n");
    // Le délai de saisie (4 s) n'est pas écoulé : rien d'écrit encore.
    expect(history()).toEqual(["2026-12-01"]);
    hide();
    await settle(20);
    expect(history()).toEqual(["2026-12-01", "2026-12-09", "2026-12-09"]);
    hide("visible");
    await settle(20);
    expect(history()).toEqual(["2026-12-01", "2026-12-09", "2026-12-09"]);
  });

  it("processus arrêté avant l'écriture : les observations sont reprises au redémarrage, sans doublon", async () => {
    const first = await start();
    await first.modify("Un.\n");
    // Arrêt brutal : ni délai écoulé ni déchargement ; seul le stockage local de l'appareil reste.
    expect(Object.keys(App.localStorage.get("flat-mind-modified-pending") as object)).toEqual(["Ancienne · 5.md"]);
    const files = snapshot(first.app);
    const second = await start(files, true);
    await second.plugin.module("timestamps")!.flushAll();
    await settle();
    expect(second.history()).toEqual(["2026-12-01", "2026-12-09"]);
    expect(App.localStorage.has("flat-mind-modified-pending")).toBe(false);
    // Un nouveau redémarrage n'ajoute rien.
    const third = await start(snapshot(second.app), true);
    await third.plugin.module("timestamps")!.flushAll();
    expect(third.history()).toEqual(["2026-12-01", "2026-12-09"]);
  });

  it("un échec d'écriture puis une reprise n'écrit chaque entrée qu'une fois", async () => {
    const { app, history, modify, plugin } = await start();
    const vault = app.vault as any;
    await modify("Un.\n");
    vault.failWrites.add("Ancienne · 5.md");
    hide();
    await settle(20);
    expect(history()).toEqual(["2026-12-01"]);
    vault.failWrites.clear();
    hide("visible");
    await settle(20);
    await plugin.module("timestamps")!.flushAll();
    expect(history()).toEqual(["2026-12-01", "2026-12-09"]);
  });
});
