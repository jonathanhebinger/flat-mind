---
id: TASK-46
title: Produire un build Flat Mind versionné et reproductible pour la recette mobile
status: In Progress
assignee:
  - '@claude'
created_date: '2026-12-09T15:33:00Z'
updated_date: '2026-12-09T16:24:00Z'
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
- [ ] #1 À partir d'une révision précise, une procédure documentée produit main.js, manifest.json et styles.css. La version et la révision du build de test sont identifiables.
- [ ] #2 Le guide couvre l'installation et la mise à jour dans .obsidian/plugins/flat-mind dans un coffre de test sur ordinateur, Android et iOS, avec le même ensemble de fichiers.
- [ ] #3 La validation standard vérifie les types, les tests et la compilation. Les tests de régression nécessaires s'exécutent sur des données de test versionnées, même lorsque le coffre personnel est absent.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Identité du build injectée par esbuild (version, révision, date du commit, modifié) ; affichée dans les réglages, par une commande et dans la console.
2. scripts/package.mjs : build depuis une révision dans un worktree temporaire, avec validation (types, tests, compilation), vers release/ avec BUILD.json et empreintes.
3. Reproductibilité : .gitattributes en LF ; vérifier deux builds identiques.
4. Coffre d'exemple versionné tests/vault-sample pour les régressions sans coffre personnel ; npm run check inclut la compilation.
5. Guide : procédure, installation et mise à jour sur ordinateur, Android et iOS.
<!-- SECTION:PLAN:END -->
