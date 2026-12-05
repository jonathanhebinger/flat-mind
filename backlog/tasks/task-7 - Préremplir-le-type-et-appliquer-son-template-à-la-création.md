---
id: TASK-7
title: Préremplir le type et appliquer son template à la création
status: To Do
assignee: []
created_date: '2026-12-05T10:57:00Z'
labels:
  - types
  - templates
milestone: m-1
dependencies:
  - TASK-6
documentation:
  - README.md
priority: medium
type: feature
ordinal: 7000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Créer une fiche depuis un dossier ou depuis un parent doit proposer le type qui correspond au contexte de saisie.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Une règle de dossier ou de parent permet de préremplir `Type` à la création. L'utilisateur peut choisir un autre type avant de créer la note.
- [ ] #2 Le type enregistré reste stable si la note est déplacée ou si ses parents changent.
- [ ] #3 Un template peut être lié à chaque type et sert à la création d'une nouvelle note de ce type.
- [ ] #4 La priorité entre règle de dossier et règle de parent, y compris avec plusieurs parents, est décidée et vérifiable sur un cas de conflit.
<!-- AC:END -->
