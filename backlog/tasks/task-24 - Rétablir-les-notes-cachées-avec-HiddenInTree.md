---
id: TASK-24
title: Rétablir les notes cachées avec HiddenInTree
status: Done
assignee:
  - '@claude'
created_date: '2026-12-06T09:32:00Z'
updated_date: '2026-12-06T09:50:00Z'
labels:
  - explorateur
  - visibilite
milestone: m-0
dependencies: []
references:
  - src/explorer/hierarchy.ts
documentation:
  - README.md
priority: high
type: feature
ordinal: 23000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Le coffre contient déjà le booléen historique `HiddenInTree`, notamment sur System, Type et Types. L'explorateur doit savoir masquer ponctuellement une note, y compris à la racine, tout en conservant la navigation et les liens vers ses enfants visibles.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 `HiddenInTree: true` masque la note dans toutes ses occurrences de l'explorateur Flat Mind. La note reste ouvrable depuis Obsidian. Le masquage prime sur `ShowAtRoot`, comme dans le cas de System marqué par les deux champs.
- [x] #2 Un enfant visible reste accessible via ses autres parents visibles. Quand tous ses parents résolus sont cachés, il reste accessible selon le placement des notes sans parent visible. Ses liens `Parents` restent intacts.
- [x] #3 Le menu contextuel permet de masquer ou réafficher une note et la barre d'outils permet d'afficher temporairement les notes cachées. Le changement durable est porté par le booléen du frontmatter, réutilisé à l'ouverture suivante.
- [x] #4 Les cas couverts comprennent une note masquée présente sous plusieurs parents, un parent masqué avec un enfant visible, les deux drapeaux actifs et la réapparition des notes lors de l'affichage temporaire.
- [x] #5 L'affichage temporaire des notes cachées reste limité aux notes dans le périmètre Flat Mind. Les fichiers hors périmètre restent exclus de la vue.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. hierarchy.ts : lire HiddenInTree (booléen true) ; garder le graphe complet (parents/children) pour les contrôles de cycle, et calculer un arbre affiché (treeChildren, treeParents, roots) sans les notes masquées ; le masquage prime sur ShowAtRoot ; un enfant dont tous les parents résolus sont masqués devient racine.
2. Option showHidden (affichage temporaire, non persisté) portée par le module ; les notes masquées réapparaissent alors, marquées visuellement.
3. Vue : utiliser l'arbre affiché pour le rendu et la révélation ; menu contextuel Masquer/Réafficher (écrit ou retire HiddenInTree via processFrontMatter) ; bouton de barre d'outils pour l'affichage temporaire.
4. Tests : note masquée sous plusieurs parents, parent masqué avec enfant visible, deux drapeaux, réapparition temporaire, menu contextuel ; README.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
HiddenInTree (booléen true) est lu dans hierarchy.ts. Le graphe complet (parents/children) reste intact pour les contrôles de cycle ; l'arbre affiché (treeChildren/treeParents/roots) retire les notes masquées. Le masquage prime sur ShowAtRoot. Un enfant dont tous les parents résolus sont masqués passe à la racine. Masquer écrit HiddenInTree: true ; réafficher retire le champ. L'affichage temporaire est un état du module (non enregistré) ; les notes masquées y sont atténuées avec une icône. Tests : tests/explorer-hidden.test.ts (6 cas : plusieurs parents, parent masqué, deux drapeaux, affichage temporaire, bouton, menu contextuel). AC5 attend le périmètre de TASK-22.

AC5 vérifié avec TASK-22 (tests/scope.test.ts) : en affichage temporaire, une note masquée hors du dossier Flat Mind reste absente.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
HiddenInTree: true masque une note dans toutes ses occurrences de l'explorateur et prime sur ShowAtRoot. Les enfants restent sous leurs autres parents visibles ou passent à la racine ; Parents n'est pas modifié. Menu contextuel Masquer/Réafficher (écrit ou retire le booléen) et bouton d'affichage temporaire limité au périmètre. Tests : tests/explorer-hidden.test.ts et tests/scope.test.ts.
<!-- SECTION:FINAL_SUMMARY:END -->
