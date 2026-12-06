---
id: TASK-23
title: Distinguer les dossiers et les notes parents dans l'explorateur
status: Done
assignee:
  - '@claude'
created_date: '2026-12-06T09:32:00Z'
updated_date: '2026-12-06T09:56:00Z'
labels:
  - explorateur
  - ui
milestone: m-0
dependencies:
  - TASK-22
references:
  - src/explorer/view.ts
  - https://obsidian.md/help/plugins/file-explorer
documentation:
  - README.md
priority: high
type: enhancement
ordinal: 22000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
La vue actuelle habille toutes les lignes comme des dossiers. Elle doit reprendre les repères visuels et les interactions familières de l'explorateur Obsidian tout en montrant les liens de parenté propres à Flat Mind.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Les dossiers physiques ont un pictogramme de dossier et une ligne qui déplie ou replie leur contenu. Les notes ont un titre qui ouvre le fichier, avec un chevron distinct lorsqu'elles ont des enfants logiques.
- [x] #2 Les notes sans parent visible dans un sous-dossier physique sont regroupées par chemin. Deux fichiers homonymes dans des dossiers différents sont identifiables. Les notes explicitement épinglées à la racine restent accessibles à la racine.
- [x] #3 La densité des lignes, l'indentation, le survol, le focus et la sélection s'intègrent au thème Obsidian. Les pictogrammes et la distinction dossier/note restent lisibles en thème clair et sombre.
- [x] #4 Une note à deux parents continue d'apparaître sous les deux branches. Déposer sur une note ajoute un parent. Les lignes de dossiers physiques déplient les dossiers et ne modifient pas `Parents`.
- [x] #5 Vérifier sur une fiche parent et un dossier physique qui portent le même nom, par exemple Journal, puis vérifier l'ouverture, le pliage, la révélation de la note active et les avertissements accessibles.
- [x] #6 Seules les notes qui relèvent du périmètre Flat Mind alimentent les groupes par dossier. Un dossier technique hors périmètre reste absent de cette vue.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Vue : lignes de dossier (classes natives nav-folder, pictogramme dossier, chevron, clic = plier/déplier, pas de dépôt) et lignes de note (nav-file, titre qui ouvre, chevron séparé seulement si enfants logiques).
2. Racines : les notes sans parent visible situées dans un sous-dossier du dossier Flat Mind sont regroupées sous des dossiers imbriqués ; les notes épinglées (ShowAtRoot) et celles à la racine du dossier restent en haut ; dossiers d'abord, puis notes.
3. Homonymes : chemin relatif en info-bulle, et sous-texte du dossier quand deux voisines portent le même titre.
4. Thème : indentation et guides natifs (tree-item-children), survol, sélection active, focus clavier (has-focus, flèches, Entrée) ; retirer l'indentation maison.
5. Révélation : déplier les dossiers et la branche menant à la note active.
6. Tests : note parent et dossier homonymes (Journal), ouverture, pliage, révélation, avertissements accessibles, dépôt sur dossier sans effet, deux branches conservées, dossiers hors périmètre absents.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Vue réécrite avec les classes natives (tree-item, nav-folder-title, nav-file-title, mod-collapsible, collapse-icon, tree-item-children) : indentation, guides, survol, sélection active et focus (has-focus) viennent du thème ; l'indentation maison a été retirée. Dossiers : pictogramme, clic = plier/déplier, aria-expanded, aucun dépôt possible. Notes : le titre ouvre, le chevron séparé déplie. Les racines non épinglées situées dans un sous-dossier du dossier Flat Mind sont regroupées sous des dossiers imbriqués (dossiers d'abord). Homonymes : aria-label « titre — chemin relatif » et sous-texte du dossier pour deux voisines de même titre. Clavier : flèches et Entrée. Badges d'avertissement en role=img avec aria-label. Vérification visuelle : DOM produit par la vue rendu avec app.css d'Obsidian 1.x en thème clair et sombre (fixture Journal note + dossier, et copie du coffre réel). Tests : tests/explorer-folders.test.ts (6 cas).
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
L'explorateur distingue les dossiers physiques (pictogramme, plier/déplier, pas de dépôt) des notes (titre qui ouvre, chevron séparé pour les enfants logiques) avec les classes et le style natifs d'Obsidian. Les notes sans parent visible d'un sous-dossier sont regroupées par chemin ; les notes épinglées restent en haut ; les homonymes sont identifiables. Révélation, clavier et avertissements accessibles. 42 tests passent ; rendu vérifié en thèmes clair et sombre avec la feuille de style d'Obsidian. Reste à voir dans Obsidian même.
<!-- SECTION:FINAL_SUMMARY:END -->
