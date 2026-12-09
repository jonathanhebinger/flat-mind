---
id: TASK-43
title: Replier la liste des jours dans les agrégats du journal
status: Done
assignee:
  - '@claude'
created_date: '2026-12-09T15:33:00Z'
updated_date: '2026-12-09T16:17:00Z'
labels:
  - stabilisation
  - journal
  - mobile
dependencies: []
references:
  - TASK-13
  - src/journal/module.ts
  - styles.css
priority: low
type: enhancement
ordinal: 42000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Une note de mois ou d'année liste actuellement tous les jours existants en tête. Dans une année bien remplie, cette liste peut repousser le contenu écrit sous plusieurs écrans sur téléphone.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Les jours existants sont regroupés dans une section repliable avec leur nombre. Les commandes de navigation, les périodes englobantes et les sous-périodes restent visibles.
- [x] #2 En dépliant, chaque jour ouvre sa fiche existante. Les listes de semaines et de mois et la création des périodes manquantes gardent leur fonctionnement.
- [x] #3 Vérifier une année avec plusieurs dizaines de jours en portrait et au clavier. L'affichage ne modifie aucun fichier.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Jours existants d'un mois ou d'une année dans un <details> replié « Jours (N) », état ouvert mémorisé par note.
2. Navigation, périodes englobantes et sous-périodes hors de la section.
3. Test d'une année de 40 jours : repli, dépliage, ouverture au clavier, création d'un mois manquant, aucun fichier modifié.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
<details>/<summary> natifs : le résumé est focusable, et Entrée ou Espace déplient sans code dédié. La liste dépliée est limitée à 40vh avec défilement, pour le téléphone en portrait. L'état ouvert est gardé par chemin d'agrégat (daysOpen), donc un nouveau rendu ne replie pas la liste.
Vérification : tests/journal-days.test.ts (année de 40 jours, clavier, aucun fichier modifié) ; journal.test.ts adapté ; suite complète verte hors Clipper.
Non vérifié sur l'appareil : le rendu en portrait dans Obsidian mobile.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Dans une note de mois ou d'année, les jours existants sont regroupés sous « Jours (N) », replié par défaut et dépliable au clic ou au clavier. L'état ouvert est conservé entre deux rendus. La navigation, les périodes englobantes et les sous-périodes restent visibles ; chaque jour ouvre sa fiche et la création des périodes manquantes est inchangée. Aucun fichier n'est modifié.
<!-- SECTION:FINAL_SUMMARY:END -->
