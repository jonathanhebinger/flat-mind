import { ExplorerView } from "../src/explorer/view";
import { settle, startPlugin } from "./helpers";

/** Ouvre la vraie vue de l'explorateur (jsdom) sur un coffre en mémoire. */
export async function openExplorer(seed: Record<string, string>, settings?: any) {
  const ctx = await startPlugin(seed, settings);
  const module = ctx.plugin.module("explorer")!;
  const view = new ExplorerView({ app: ctx.app } as any, module);
  ctx.app.workspace.getLeavesOfType = () => [{ view }];
  view.load();
  await view.onOpen();
  const rows = (path?: string) =>
    [...view.contentEl.querySelectorAll<HTMLElement>(".flat-mind-row")].filter((r) => !path || r.dataset.path === path);
  const isCollapsed = (row: HTMLElement) => row.closest(".flat-mind-node")!.classList.contains("is-collapsed");
  const expand = (row: HTMLElement) => row.querySelector<HTMLElement>(".flat-mind-toggle")!.click();
  /** Branche (chemin du parent affiché) d'une occurrence. */
  const branch = (row: HTMLElement) =>
    row.closest(".tree-item-children")?.parentElement?.querySelector(".flat-mind-row")?.getAttribute("data-path") ?? null;
  /** Déplie depuis une racine la branche qui passe par `via` (sinon le premier parent) jusqu'à `path`. */
  const reveal = (path: string, via?: string) => {
    const h = module.hierarchy;
    const chain = [path];
    if (via) chain.unshift(via);
    while (!h.roots.includes(chain[0])) {
      const up = h.treeParentsOf(chain[0])[0];
      if (!up) throw new Error(`Aucune branche visible vers ${path}`);
      chain.unshift(up);
    }
    for (let i = 0; i < chain.length - 1; i++) {
      const candidates = rows(chain[i]).filter((r) => branch(r) === (i === 0 ? null : chain[i - 1]));
      const row = candidates[0];
      if (row && isCollapsed(row)) expand(row);
    }
    return rows(path).find((r) => chain.length < 2 || branch(r) === chain[chain.length - 2]) ?? rows(path)[0];
  };
  const drop = async (source: HTMLElement, target: HTMLElement) => {
    source.dispatchEvent(new Event("dragstart"));
    target.dispatchEvent(new Event("dragover", { cancelable: true }));
    target.dispatchEvent(new Event("drop", { cancelable: true }));
    await settle();
  };
  return { ...ctx, module, view, rows, expand, branch, reveal, drop, isCollapsed };
}
