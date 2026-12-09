---
id: TASK-52
title: Ajouter ou créer une fiche depuis une liste de relations
status: Done
assignee:
  - '@claude'
created_date: '2026-12-09T16:32:00Z'
updated_date: '2026-12-09T16:42:00Z'
labels:
  - relations
  - presentation
  - mobile
milestone: m-1
dependencies: []
references:
  - TASK-28
  - TASK-33
  - TASK-41
  - src/presentation/cells.ts
  - src/presentation/layout-view.ts
  - src/ui/suggest.ts
  - tests/relation-create.test.ts
documentation:
  - README.md
priority: medium
type: enhancement
ordinal: 51000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Dans une fiche Flat Mind, le bouton d’ajout de cible ouvre déjà le sélecteur. Créer une fiche y demande de commencer par saisir une recherche, et en format liste le bouton est rendu à part des éléments. L’ajout et la création doivent être repérables depuis la liste elle-même, aussi bien pour une relation directe que pour son inverse.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Les listes de cibles des relations directes et inverses affichent une action `+` en fin de liste dans la fiche courante, y compris si la liste est vide. Elle est visible dans l’en-tête et le pied lorsqu’une relation y est placée en format liste. La même action reste accessible dans le panneau, sans doublonner le bouton existant.
- [x] #2 L’action permet de choisir une fiche existante compatible ou de créer directement une fiche, même avant d’avoir saisi un terme de recherche. Le sélecteur actuel conserve son raccourci de création avec un titre déjà saisi.
- [x] #3 Créer ouvre la modale habituelle avec le type cible présélectionné et ses sous-types compatibles. Une fois la création validée, la fiche est liée et l’utilisateur reste sur sa fiche d’origine. La relation inverse est synchronisée selon le modèle dans les deux sens.
- [x] #4 Le bouton est utilisable au toucher et au clavier et porte un nom accessible contextualisé. Annuler préserve les liens existants. Les règles existantes de cardinalité et de remplacement s’appliquent aux liens ajoutés comme aux fiches créées.
- [x] #5 Vérifier une relation directe et son inverse avec liste vide puis renseignée, le choix d’une fiche existante, la création directe, l’annulation et une relation simple déjà occupée.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Bouton + déplacé dans la liste de cibles (fin de liste, même vide), avec un nom contextualisé ; un seul par relation, dans le panneau comme dans les bandeaux.
2. Sélecteur : « Créer une fiche… » en tête sans recherche ; « Créer « texte » » après les résultats sinon.
3. Création par la modale habituelle (type cible et sous-types), lien et inverse via addTarget, on reste sur la fiche d'origine.
4. Tests : relation directe et inverse, liste vide puis renseignée, choix existant, création directe, annulation, relation simple occupée.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Le + est un iconButton dans .flat-mind-chips (classe .flat-mind-relation-add), donc dernier élément de la liste en format liste comme en ligne. Nom accessible « Ajouter ou créer : <nom du champ> ». Le focus revient sur ce bouton après le sélecteur (data-relation-add).
Comportement de TASK-28 modifié volontairement : avec une recherche vide, la ligne de création { create: "" } est proposée en tête. Le test de TASK-28 est mis à jour.
Les règles de cardinalité et de remplacement ne changent pas : addTarget remplace la valeur d'une relation simple, et un inverse simple occupé passe par le dialogue Remplacer/Annuler.
Vérification : tests/relation-list-add.test.ts 4/4 ; relation-create, keyboard, alias-search et perf adaptés au nouveau sélecteur.
Hors ticket : le test facultatif « coffre réel » de layout.test.ts échoue aussi sans ce changement, car la Layout de Sources · 3 a changé dans le coffre depuis l'écriture du test.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Chaque liste de cibles, directe ou inverse, se termine par un bouton + accessible (« Ajouter ou créer : <relation> »), même vide, dans le panneau, l'en-tête et le pied, sans doublon. Sans recherche, le sélecteur propose « Créer une fiche… » en tête ; la fiche est créée par la modale habituelle (type cible et sous-types), liée avec son inverse, et l'on reste sur la fiche d'origine. Annuler ne change rien ; les règles de cardinalité et de remplacement s'appliquent.
<!-- SECTION:FINAL_SUMMARY:END -->
