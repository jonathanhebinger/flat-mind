---
id: TASK-10
title: Afficher en tête de note les champs choisis par type
status: To Do
assignee: []
created_date: '2026-12-05T10:57:00Z'
updated_date: '2026-12-05T11:46:00Z'
labels:
  - presentation
milestone: m-1
dependencies:
  - TASK-9
documentation:
  - README.md
priority: medium
type: feature
ordinal: 10000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
La lecture d'une fiche doit faire apparaître les informations utiles à son type. Le coffre contient déjà des exemples de disposition dans `Layout` et `FieldOrder`.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Le modèle permet de choisir les champs de l'en-tête et de les ordonner.
- [ ] #2 Deux notes du même type suivent cette disposition. Un champ masqué reste présent dans le frontmatter et accessible dans le panneau.
- [ ] #3 Une fiche reste lisible quand un champ de son en-tête est vide ou absent du frontmatter. La reprise des anciennes dispositions relève de TASK-17.
- [ ] #4 Chaque valeur éditable visible dans l'en-tête peut être modifiée directement dans sa ligne avec le même contrôle que dans le panneau latéral.
<!-- AC:END -->
