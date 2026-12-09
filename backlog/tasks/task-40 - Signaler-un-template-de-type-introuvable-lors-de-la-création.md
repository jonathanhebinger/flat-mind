---
id: TASK-40
title: Signaler un template de type introuvable lors de la création
status: Done
assignee:
  - '@claude'
created_date: '2026-12-09T15:32:00Z'
updated_date: '2026-12-09T16:07:00Z'
labels:
  - stabilisation
  - types
  - templates
dependencies: []
references:
  - TASK-7
  - src/types/creation.ts
  - src/types/model.ts
  - src/presentation/panel.ts
priority: medium
type: enhancement
ordinal: 39000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Un type peut garder une référence de template introuvable. La fiche est alors créée sans le contenu attendu et la création ne signale pas la cause. Le template peut être déclaré par un type parent.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Si le template effectif d'un type est introuvable, la création indique la référence et le type qui la déclare, y compris si elle est héritée.
- [x] #2 L'utilisateur peut poursuivre avec une fiche et ses champs habituels en comprenant que le template n'est pas appliqué. Un type dépourvu de template ne déclenche aucun avertissement.
- [x] #3 Les cas d'un template valide et d'un template hérité introuvable sont vérifiés.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. NoteCreator.templateProblem : template effectif non résolu, avec la référence et le type qui le déclare (hérité ou non).
2. Fenêtre de création : avertissement mis à jour à chaque changement de type ; message après création.
3. Tests : template hérité introuvable, template propre introuvable, template valide, type sans template.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Avertissement (.flat-mind-create-warning) recalculé au choix du type, à la suggestion par parent ou dossier, et à l'ouverture. La création continue avec les champs vides du type ; un message rappelle ensuite que le template n'a pas été appliqué.
Vérification : tests/missing-template.test.ts 3/3 ; suite complète 161 réussis, 2 échecs Clipper préexistants.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Quand le template effectif d'un type est introuvable, la fenêtre de création le signale avant de créer, avec la référence et le type qui la déclare (y compris hérité). La fiche est créée avec ses champs, puis un message confirme que le template n'a pas été appliqué. Sans template ou avec un template valide, aucun avertissement.
<!-- SECTION:FINAL_SUMMARY:END -->
