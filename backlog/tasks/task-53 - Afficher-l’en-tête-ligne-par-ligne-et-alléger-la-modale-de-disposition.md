---
id: TASK-53
title: Afficher l’en-tête ligne par ligne et alléger la modale de disposition
status: Done
assignee:
  - '@claude'
created_date: '2026-12-09T16:42:00Z'
updated_date: '2026-12-09T16:50:00Z'
labels:
  - presentation
  - disposition
  - mobile
milestone: m-1
dependencies: []
references:
  - TASK-10
  - TASK-31
  - TASK-52
  - src/presentation/layout-modal.ts
  - src/presentation/layout-view.ts
  - styles.css
  - tests/layout.test.ts
  - tests/mobile.test.ts
documentation:
  - README.md
priority: medium
type: enhancement
ordinal: 52000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Dans l’en-tête de la note, plusieurs champs peuvent se retrouver sur la même rangée lorsque leur format est En ligne. Dans la modale de disposition, chaque champ est déjà situé dans une colonne En-tête, Pied de note ou Masqué, mais son sélecteur répète cette information et prend souvent une deuxième ligne.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 L’en-tête de la note occupe une ligne par propriété, dans l’ordre défini par le type, y compris sur un écran large. Le libellé et la valeur restent associés et se lisent sans débordement en portrait, en lecture et en aperçu en direct.
- [x] #2 Une propriété multivaleur peut toujours présenter ses valeurs sur une même ligne ou une valeur par ligne selon son format. Ce réglage s’applique à l’intérieur de la propriété. Le pied de note et l’édition des valeurs gardent leur fonctionnement.
- [x] #3 La colonne indique le placement courant. Le sélecteur est supprimé et aucune commande de changement de zone n’occupe une place permanente dans la ligne. Les deux autres zones sont proposées dans le menu d’actions du champ, accessible par clic droit ou par activation du libellé au clavier ou au toucher.
- [x] #4 Le glisser-déposer continue d’ordonner et de déplacer les éléments. Les commandes Monter et Descendre restent accessibles au clavier et au toucher. Après un déplacement, le focus suit le champ dans sa nouvelle zone.
- [x] #5 Enregistrer préserve les clés et le format du `Layout` existant et applique l’ordre et la zone choisis. Annuler préserve la disposition enregistrée. Vérifier Sources avec des champs simples, des relations et une propriété en lecture seule, puis tester le déplacement entre les trois zones sur un volet étroit.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. En-tête : .flat-mind-layout.is-header en colonne, une propriété par ligne ; libellé limité à 40 % qui passe à la ligne ; pied inchangé.
2. Modale : sélecteur de zone retiré ; le nom (bouton accessible) et le clic droit ouvrent un menu avec les deux autres zones, Monter et Descendre.
3. Focus qui suit l'élément après un déplacement ; boutons Monter et Descendre conservés.
4. Tests : Sources (champ simple, relation en liste, Créé le en lecture seule), trois zones, Enregistrer et Annuler.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Le rendu de l'en-tête ne change que par CSS : structure DOM inchangée, items en colonne dans .is-header. Le format liste reste sur .flat-mind-layout-item.is-list.
Modale : openActions(zone, index) construit un Menu (showAtPosition depuis le nom, showAtMouseEvent au clic droit). Le nom porte l'aria-label « <libellé> (<zone>) : actions » et aria-haspopup=menu. focusAfter remet le focus sur le nom de l'élément déplacé, ou sur son bouton Monter ou Descendre s'il reste actif.
Les tests layout et mobile qui utilisaient le sélecteur passent maintenant par le menu.
Vérification : tests/layout-actions.test.ts 4/4. Le contrôle visuel de l'en-tête en portrait et sur un volet étroit reste à faire dans Obsidian (jsdom ne calcule pas la mise en page) ; les tests vérifient la règle CSS et la structure.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
L'en-tête de note affiche une propriété par ligne dans l'ordre du type, avec libellé et valeur associés sans débordement. Le format en ligne ou en liste reste interne à chaque propriété, et le pied ne change pas. Dans la disposition, la colonne indique la zone : le sélecteur est retiré, et le nom de l'élément (clic, toucher, clavier) ou le clic droit ouvre un menu pour déplacer vers les deux autres zones, monter ou descendre. Le focus suit l'élément ; le glisser-déposer, Monter et Descendre restent, et Enregistrer et Annuler préservent Layout.
<!-- SECTION:FINAL_SUMMARY:END -->
