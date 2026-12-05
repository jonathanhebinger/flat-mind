---
id: TASK-9
title: Éditer toutes les propriétés depuis le panneau latéral
status: To Do
assignee: []
created_date: '2026-12-05T10:57:00Z'
updated_date: '2026-12-05T11:32:00Z'
labels:
  - presentation
milestone: m-1
dependencies:
  - TASK-5
  - TASK-6
  - TASK-8
documentation:
  - README.md
priority: medium
type: feature
ordinal: 9000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Le panneau latéral est la surface de saisie complète, y compris pour les propriétés qui restent masquées dans l'en-tête.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Le panneau suit la note active et présente les propriétés de base, celles du type, les relations et les propriétés déjà stockées dans la fiche.
- [ ] #2 Chaque valeur éditable se modifie directement dans sa ligne avec le contrôle du type, y compris les choix multiples et les relations. Les menus et calendriers peuvent s'ancrer au champ.
- [ ] #3 Une propriété masquée dans l'en-tête reste accessible dans le panneau. Une fiche incomplète peut être saisie et enregistrée.
- [ ] #4 Une saisie invalide affiche une erreur dans la ligne en conservant la valeur enregistrée. Une saisie valide préserve le reste du frontmatter.
<!-- AC:END -->
