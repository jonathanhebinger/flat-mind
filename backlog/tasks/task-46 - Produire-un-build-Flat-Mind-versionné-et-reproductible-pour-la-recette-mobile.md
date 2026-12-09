---
id: TASK-46
title: Produire un build Flat Mind versionné et reproductible pour la recette mobile
status: Done
assignee:
  - '@claude'
created_date: '2026-12-09T15:33:00Z'
updated_date: '2026-12-09T16:26:00Z'
labels:
  - stabilisation
  - build
  - mobile
  - distribution
dependencies: []
references:
  - manifest.json
  - versions.json
  - package.json
  - scripts/deploy.mjs
  - README.md
priority: high
type: chore
ordinal: 45000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Le dépôt local et l'installation du coffre portent la même version 0.1.0, mais leurs bundles diffèrent. Les essais sur plusieurs appareils doivent pouvoir identifier exactement le build utilisé.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 À partir d'une révision précise, une procédure documentée produit main.js, manifest.json et styles.css. La version et la révision du build de test sont identifiables.
- [x] #2 Le guide couvre l'installation et la mise à jour dans .obsidian/plugins/flat-mind dans un coffre de test sur ordinateur, Android et iOS, avec le même ensemble de fichiers.
- [x] #3 La validation standard vérifie les types, les tests et la compilation. Les tests de régression nécessaires s'exécutent sur des données de test versionnées, même lorsque le coffre personnel est absent.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Identité du build injectée par esbuild (version, révision, date du commit, modifié) ; affichée dans les réglages, par une commande et dans la console.
2. scripts/package.mjs : build depuis une révision dans un worktree temporaire, avec validation (types, tests, compilation), vers release/ avec BUILD.json et empreintes.
3. Reproductibilité : .gitattributes en LF ; vérifier deux builds identiques.
4. Coffre d'exemple versionné tests/vault-sample pour les régressions sans coffre personnel ; npm run check inclut la compilation.
5. Guide : procédure, installation et mise à jour sur ordinateur, Android et iOS.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Écart constaté : le bundle de 0.1.0 dans le coffre n'avait aucune identité. main.js porte maintenant version, révision, date du commit et l'indicateur « modifié », visibles dans Réglages → Build, par la commande « Afficher la version du build » et dans la console.
Le premier essai de scripts/package.mjs a échoué : avec core.autocrlf=true, l'extraction écrit les fichiers en CRLF, et vitest ne retire pas la ligne #! des scripts .mjs (SyntaxError dans 3 fichiers de test). Corrigé par .gitattributes (eol=lf), qui fixe aussi les octets de styles.css d'une machine à l'autre.
Vérification : npm run package sur 317d4c1, deux fois → BUILD.json identiques (main.js sha256 b04167de…), dirty false, 168 tests sur la révision extraite. Worktree retiré ; le lien node_modules est retiré avant le worktree et n'est jamais supprimé récursivement.
Données versionnées : tests/vault-sample (21 notes) + tests/sample-vault.test.ts (hiérarchie, journal, types et inverses, aucune écriture au chargement). Les tests « coffre réel » restent facultatifs.
Non vérifié sur l'appareil : installation Android et iOS en suivant le guide (à faire avec la recette TASK-31 et TASK-47).
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
npm run package -- <révision> produit, depuis une révision précise et sans les modifications locales, release/flat-mind-<version>-<révision>/ (main.js, manifest.json, styles.css, BUILD.json avec empreintes), après la validation standard. Deux builds de la même révision sont identiques. Chaque build affiche sa version et sa révision dans les réglages, par une commande et dans la console. Le guide couvre l'installation et la mise à jour sur ordinateur, Android, iOS et avec Obsidian Sync. npm run check vérifie types, tests et compilation ; les régressions tournent sur le coffre d'exemple versionné.
<!-- SECTION:FINAL_SUMMARY:END -->
