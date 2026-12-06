---
id: TASK-13
title: Créer les fiches de semaine, de mois et d'année
status: Done
assignee:
  - '@claude'
created_date: '2026-12-05T10:57:00Z'
updated_date: '2026-12-06T11:10:00Z'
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
- [x] #1 Semaine, mois et année sont des types de période distincts, chacun avec son propre template, ses dates explicites et une seule note par période.
- [x] #2 Les titres initiaux suivent `YYYY-Www` en semaine ISO, `YYYY-MM` au mois et `YYYY` à l'année. Le changement d'année ISO est vérifié.
- [x] #3 La navigation entre semaines crée la semaine précédente ou suivante si elle manque.
- [x] #4 Le contenu automatique de l'agrégat est à trancher avant de coder cet affichage. Préciser s'il affiche les liens, des extraits de sections ou seulement le template de bilan.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Vérifier semaine, mois et année dans le module Journal.
2. Trancher et documenter le contenu automatique de l'agrégat.
3. Tests : types de période, titres et semaines ISO au changement d'année, navigation entre semaines, agrégat sans écriture.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Décision pour le critère 4, conforme à la décision antérieure « agrégats calculés à l'affichage » : le bandeau affiche des liens calculés (navigation, périodes englobantes, sous-périodes, jours existants d'un mois ou d'une année, liens à créer), sans extrait de section ni écriture ; le bilan vient du template de chaque type de période. Décision documentée dans le README.
tests/journal.test.ts (bloc TASK-13, 4 cas) : 2026-W49, 2026-12 et 2026 créés avec leurs dates et leur template, une seule note par période ; semaines ISO 2026-W53 (31/12/2026 au 03/01/2027), 2027-W01 au 04/01/2027, 2025-W01 au 30/12/2024, 2020-W53 au 03/01/2021 ; Suivant depuis 2026-W53 crée 2027-W01, Précédent revient puis crée 2026-W52 ; le mois liste ses semaines à créer et ses deux jours existants sans modifier le fichier.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Semaine, mois et année sont trois types de période distincts : chacun a son template, ses dates explicites et une seule note par période. Titres YYYY-Www (semaine ISO), YYYY-MM et YYYY. La navigation entre semaines crée la voisine, y compris au changement d'année ISO.
Décision documentée : l'agrégat n'affiche que des liens calculés à l'ouverture, et le bilan vient du template.
Vérifié par tests/journal.test.ts (4 cas), sans changement de code.
<!-- SECTION:FINAL_SUMMARY:END -->
