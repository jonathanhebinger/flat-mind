---
id: TASK-4
title: Ajouter un parent depuis l'explorateur
status: Done
assignee:
  - '@claude'
created_date: '2026-12-05T10:57:00Z'
updated_date: '2026-12-05T11:57:00Z'
labels:
  - explorateur
milestone: m-0
dependencies:
  - TASK-3
documentation:
  - README.md
priority: high
type: feature
ordinal: 4000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Le glisser-déposer doit ajouter un chemin de navigation à une note existante. C'est le dernier scénario du premier livrable.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Déposer une note à deux parents sous un troisième la rend accessible par les trois branches.
- [x] #2 Les deux liens d'origine, le fichier physique, son nom et son type sont conservés.
- [x] #3 Déposer sur un parent déjà présent ne crée pas de doublon. Le dépôt sur soi-même ou sur un descendant n'ajoute pas de cycle.
- [x] #4 Le parcours est validé sur une note représentative du coffre existant ou une fixture qui reprend la même structure.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Glisser une ligne de l'arbre (ou un fichier de l'explorateur Obsidian) sur une autre ligne : ajout du lien cible à Parents via processFrontMatter.
2. Les valeurs existantes sont recopiées telles quelles (y compris celles lues dans Parent) ; fichier, nom et Type intacts.
3. Refus : parent déjà présent (doublon), dépôt sur soi-même, dépôt sur un descendant (cycle) ; retour par Notice.
4. Même service pour le menu contextuel « Ajouter un parent… » et la commande sur la note active.
5. Test DOM sur la note réelle « Cosmologie des Trous Noirs · 5I » (deux parents).
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Vérification : tests/explorer-drop.test.ts déclenche dragstart/drop sur la vraie ExplorerView (jsdom) avec une copie en mémoire du coffre réel : « Cosmologie des Trous Noirs · 5I » (Cosmologie, Sélection Naturelle) déposée sur « Entropie · 5H » → Parents passe à 3 liens, les 2 liens d'origine sont identiques, id/Name/Type/corps inchangés, aucun fichier créé, trois occurrences dans l'arbre. Doublon refusé sans écriture, dépôt sur soi et sur un descendant refusés.
Une note ne portant que Parent garde ce lien recopié dans Parents (Parent intact) : à revoir si TASK-16 fixe « Parents seul ».
Mêmes règles pour le menu contextuel « Ajouter un parent… », la commande « Ajouter un parent à la note active » et le bouton du panneau. Le glisser depuis l'explorateur de fichiers d'Obsidian passe par app.dragManager (API interne), non testé hors Obsidian.

Mise à jour (Parents seul) : le champ Parent n'est ni lu ni recopié ; seul le lien déposé est ajouté aux valeurs existantes de Parents.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Ajout de parent par glisser-déposer dans l'arbre Flat Mind (et depuis l'explorateur de fichiers), menu contextuel et commande : lien ajouté à Parents sans toucher aux liens existants, au fichier, au nom ni au type ; doublons, auto-parenté et cycles refusés avec un message. Vérifié sur une note réelle à deux parents (copie en mémoire) et sur la fixture. Glisser depuis l'explorateur natif à confirmer dans Obsidian.
<!-- SECTION:FINAL_SUMMARY:END -->
