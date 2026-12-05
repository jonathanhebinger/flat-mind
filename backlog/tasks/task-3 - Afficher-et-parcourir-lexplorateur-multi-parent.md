---
id: TASK-3
title: Afficher et parcourir l'explorateur multi-parent
status: Done
assignee:
  - '@claude'
created_date: '2026-12-05T10:57:00Z'
updated_date: '2026-12-05T12:05:00Z'
labels:
  - explorateur
milestone: m-0
dependencies:
  - TASK-2
documentation:
  - README.md
priority: high
type: feature
ordinal: 3000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
L'utilisateur veut retrouver ses notes par plusieurs chemins dans un explorateur, tout en gardant un seul fichier Markdown.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Une note à deux parents figure dans les deux branches et cliquer sur l'une ou l'autre occurrence ouvre le même fichier.
- [x] #2 Les notes sans parent ou sans type restent accessibles. Un cycle ne provoque ni boucle de navigation ni blocage de l'affichage.
- [x] #3 L'arbre se met à jour après un changement de `Parents` sans redémarrage d'Obsidian.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Vue ItemView latérale : racines = notes sans parent résolu (+ ShowAtRoot), enfants rendus à la demande.
2. Chaque occurrence porte le chemin du fichier : clic = ouverture du même fichier (Ctrl/Cmd = nouvel onglet).
3. Cycle : une note déjà ancêtre dans la branche est affichée marquée, non dépliable ; les notes inaccessibles (cycle sans racine) deviennent racines.
4. Mise à jour : reconstruction du graphe sur changed/create/delete/rename, redessin si la signature change, branches dépliées conservées.
5. Tests DOM (jsdom) sur la vue et sur le coffre réel en mémoire.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Vérification : tests/explorer-view.test.ts exécute la vraie ExplorerView sous jsdom (runtime Obsidian simulé) : deux occurrences d'Andrew Huberman (fixture) dans deux branches, clic sur chacune = même fichier ouvert ; notes sans frontmatter / sans parent à la racine ; cycle A↔B rendu une fois en racine, répétition marquée is-cycle et non dépliable ; Parents modifié → arbre redessiné, branches dépliées conservées.
Coffre réel (copie en mémoire) : « Cosmologie des Trous Noirs · 5I » (parents Cosmologie · 5J et Sélection Naturelle · 5K) s'ouvre depuis ses deux branches.
Constat pour TASK-17 : deux notes pointent vers [[Philippe Silberzahn · 42]] alors que le fichier est « Philippe Silberzahn.md » ; l'explorateur les affiche avec un avertissement « Parent introuvable ».
Réglages : HiddenInTree masque les notes système, ShowAtRoot les affiche aussi à la racine (désactivables).

Mise à jour (Parents seul) : HiddenInTree et ShowAtRoot ne sont plus lus ; les racines sont exactement les notes sans parent résolu (plus les points d'entrée de cycles). Les notes système du coffre apparaissent donc sous System tant que TASK-17 ne les a pas reprises.

Retour utilisateur : tout se retrouvait sous System. ShowAtRoot: true est de nouveau lu : la note apparaît aussi à la racine, en restant sous ses parents (Parents reste la seule source de parenté). HiddenInTree n'est toujours pas lu. Tests : hierarchy.test.ts et explorer-view.test.ts.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Vue latérale Flat Mind (src/explorer/view.ts, module.ts) : arbre multi-parent rendu à la demande, badge ×N pour les notes à plusieurs parents, avertissement pour un parent introuvable, cycles marqués et non dépliables, notes inaccessibles promues racines, mise à jour à chaud sur changement de métadonnées. Vérifié par 5 tests DOM dont un sur le coffre réel. Rendu visuel à confirmer dans Obsidian.
<!-- SECTION:FINAL_SUMMARY:END -->
