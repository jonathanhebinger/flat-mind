---
id: TASK-54
title: Créer une fiche sous son type par défaut
status: Done
assignee:
  - '@claude'
created_date: '2026-12-11T20:56:00Z'
updated_date: '2026-12-11T20:56:00Z'
labels:
  - bug
  - types
dependencies: []
priority: high
ordinal: 53000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Une fiche créée depuis l'onglet Types (par exemple Nouvelle fiche « Sources ») reçoit le type mais aucun parent. Elle n'apparaît donc pas sous Sources dans l'explorateur, alors que dans le coffre les fiches d'un type sont rangées sous la note de ce type. Signalé à la recette avant la release 0.1.0.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Une fiche créée depuis l'onglet Types a pour parent la note de son type, proposé comme parent retirable dans la fenêtre de création
- [x] #2 Choisir un autre type dans la fenêtre remplace ce parent par défaut, tant que les parents n'ont pas été modifiés à la main
- [x] #3 Des parents fournis par le contexte (fiche enfant, explorateur) sont gardés tels quels, sans ajout du type
- [x] #4 Un parent retiré ou ajouté à la main n'est plus modifié par un changement de type
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Dans CreateNoteModal : parent par défaut = type choisi (contexte ou choix manuel), suivi tant que parentsTouched est faux ; tests dans tests/refresh-focus.test.ts.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
CreateNoteModal suit defaultParent et parentsTouched. Le type imposé par le contexte (onglet Types, création depuis une relation) ou choisi dans la liste devient le premier parent. Un type proposé d'après les parents ou une règle de dossier n'ajoute rien, ce qui évite qu'un parent ajouté change à son tour la proposition. Tests : tests/refresh-focus.test.ts (2 tests TASK-54), plus les tests existants des onglets Types et des relations, verts.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Une fiche créée depuis l'onglet Types, ou dont on choisit le type, est créée sous la note de son type, proposé comme parent retirable qui suit un changement de type tant que les parents ne sont pas modifiés à la main. Les parents fournis par le contexte restent inchangés.
<!-- SECTION:FINAL_SUMMARY:END -->
