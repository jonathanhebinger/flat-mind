---
id: TASK-17
title: Reprendre et nettoyer le coffre existant au besoin
status: To Do
assignee: []
created_date: '2026-12-05T11:46:00Z'
labels:
  - reprise
  - simplification
milestone: m-0
dependencies:
  - TASK-3
documentation:
  - README.md
priority: high
type: task
ordinal: 16000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
La reprise de l'ancien frontmatter est une intervention ponctuelle. Le but est de retrouver les notes et leurs liens dans l'explorateur, puis de continuer avec la seule convention cible.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Un inventaire sur une copie indique les notes déjà conformes et les cas à reprendre. Il couvre `Parent` et `Parents`, `Nom` et `Name`, les références aux anciens types et l'éventuel rôle de `Children`, `DerivedRelations`, `FieldOrder` et `Layout`.
- [ ] #2 Seules les notes qui ont besoin d'une conversion sont modifiées. Les champs ambigus sont signalés pour arbitrage, y compris si un `Parent` générique contredit une liste `Parents` explicite.
- [ ] #3 La conversion préserve le corps, les titres utiles, les parents et les relations métier. Une ancienne note système peut être retirée après vérification que son rôle est repris et que ses références sont résolues.
- [ ] #4 Sur une copie, une note à deux parents reste accessible par ses deux branches après reprise. Une seconde exécution ne change pas les notes déjà converties. La reprise des chemins du journal suit TASK-14.
<!-- AC:END -->
