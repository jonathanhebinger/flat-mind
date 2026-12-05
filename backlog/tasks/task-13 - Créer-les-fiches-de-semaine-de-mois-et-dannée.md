---
id: TASK-13
title: Créer les fiches de semaine, de mois et d'année
status: To Do
assignee: []
created_date: '2026-12-05T10:57:00Z'
labels:
  - journal
  - templates
milestone: m-2
dependencies:
  - TASK-12
documentation:
  - README.md
priority: medium
type: feature
ordinal: 13000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Les jours doivent pouvoir se relire depuis des notes d'agrégat. Les fiches de période peuvent aussi accueillir un bilan rédigé par l'utilisateur.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Semaine, mois et année sont des types de période distincts, chacun avec son propre template, ses dates explicites et une seule note par période.
- [ ] #2 Les titres initiaux suivent `YYYY-Www` en semaine ISO, `YYYY-MM` au mois et `YYYY` à l'année. Le changement d'année ISO est vérifié.
- [ ] #3 La navigation entre semaines crée la semaine précédente ou suivante si elle manque.
- [ ] #4 Le contenu automatique de l'agrégat est à trancher avant de coder cet affichage. Préciser s'il affiche les liens, des extraits de sections ou seulement le template de bilan.
<!-- AC:END -->
