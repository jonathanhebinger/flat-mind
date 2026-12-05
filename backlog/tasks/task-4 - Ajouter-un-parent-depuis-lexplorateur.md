---
id: TASK-4
title: Ajouter un parent depuis l'explorateur
status: To Do
assignee: []
created_date: '2026-12-05T10:57:00Z'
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
- [ ] #1 Déposer une note à deux parents sous un troisième la rend accessible par les trois branches.
- [ ] #2 Les deux liens d'origine, le fichier physique, son nom et son type sont conservés.
- [ ] #3 Déposer sur un parent déjà présent ne crée pas de doublon. Le dépôt sur soi-même ou sur un descendant n'ajoute pas de cycle.
- [ ] #4 Le parcours est validé sur une note représentative du coffre existant ou une fixture qui reprend la même structure.
<!-- AC:END -->
