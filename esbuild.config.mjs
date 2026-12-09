import esbuild from "esbuild";
import builtins from "builtin-modules";
import { execSync } from "node:child_process";
import { readFileSync } from "node:fs";

const production = process.argv.includes("--production");
const watch = process.argv.includes("--watch");

/**
 * Identité du build, inscrite dans main.js : version du manifeste, révision git et date de cette
 * révision (pas l'heure du build, pour qu'une même révision redonne le même fichier). « modifié »
 * signale des changements suivis non validés dans l'arbre de travail.
 */
function buildInfo() {
  const git = (args) => {
    try {
      return execSync(`git ${args}`, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    } catch {
      return "";
    }
  };
  const version = JSON.parse(readFileSync("manifest.json", "utf8")).version;
  const commit = process.env.FLAT_MIND_BUILD_COMMIT ?? git("rev-parse --short=12 HEAD");
  const date = process.env.FLAT_MIND_BUILD_DATE ?? git("show -s --format=%cs HEAD");
  const dirty = process.env.FLAT_MIND_BUILD_COMMIT ? false : git("status --porcelain --untracked-files=no") !== "";
  return { version, commit, date, dirty };
}

const context = await esbuild.context({
  entryPoints: ["src/main.ts"],
  bundle: true,
  external: [
    "obsidian",
    "electron",
    "@codemirror/autocomplete",
    "@codemirror/collab",
    "@codemirror/commands",
    "@codemirror/language",
    "@codemirror/lint",
    "@codemirror/search",
    "@codemirror/state",
    "@codemirror/view",
    "@lezer/common",
    "@lezer/highlight",
    "@lezer/lr",
    ...builtins,
  ],
  format: "cjs",
  target: "es2020",
  logLevel: "info",
  sourcemap: production ? false : "inline",
  treeShaking: true,
  outfile: "main.js",
  define: { __FLAT_MIND_BUILD__: JSON.stringify(buildInfo()) },
});

if (watch) {
  await context.watch();
} else {
  await context.rebuild();
  await context.dispose();
}
