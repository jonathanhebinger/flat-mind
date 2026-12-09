---
id: TASK-39
title: Actualiser les bandeaux de fiche après une saisie avec deux volets ouverts
status: Done
assignee:
  - '@claude'
created_date: '2026-12-09T15:32:00Z'
updated_date: '2026-12-09T16:05:00Z'
labels:
  - stabilisation
  - presentation
  - edition
dependencies: []
references:
  - TASK-10
  - src/core/decorations.ts
  - tests/layout.test.ts
priority: medium
type: bug
ordinal: 38000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Avec deux volets ouverts, le premier peut différer son rendu pendant la saisie et le second efface ce report. Après la perte de focus, le premier bandeau peut alors rester sur l'ancienne valeur.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Les bandeaux en-tête et pied de deux volets convergent vers les données actuelles après la fin de la saisie, quel que soit l'ordre dans lequel les volets sont actualisés.
- [x] #2 Une valeur en cours de saisie garde le focus et son contenu jusqu'à validation ou annulation. Aucun bandeau n'est dupliqué en lecture ou en aperçu en direct.
- [x] #3 Un test à deux volets reproduit une actualisation différée déclenchée pendant l'édition.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Remettre l'indicateur de rafraîchissement différé à zéro une fois par passage sur tous les volets, et non à chaque volet.
2. Test à deux volets, dans les deux ordres d'actualisation.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Cause : decorate(view) remettait deferred à false au début de chaque volet ; le second volet effaçait donc le report du premier, et focusout ne redessinait plus rien.
Correctif : la remise à zéro se fait dans refreshAll, avant le parcours des volets.
Fake : iterateAllLeaves parcourt workspace.leaves.
Vérification : tests/two-panes.test.ts 2/2 ; sur l'ancien code, le premier test échoue. La saisie garde son focus et il n'y a qu'un bandeau par position. Suite complète verte hors Clipper.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Avec deux volets ouverts, un bandeau laissé tel quel pendant une saisie est redessiné à la fin de celle-ci, quel que soit l'ordre d'actualisation des volets. La saisie garde son focus, sans bandeau dupliqué.
<!-- SECTION:FINAL_SUMMARY:END -->
