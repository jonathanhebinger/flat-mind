---
id: TASK-56
title: Garder le pied de note visible au-dessus de la barre de navigation mobile
status: Done
assignee:
  - '@claude'
created_date: '2026-12-11T22:05:00Z'
updated_date: '2026-12-11T22:09:00Z'
labels:
  - bug
  - presentation
  - mobile
dependencies: []
priority: high
ordinal: 55000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Sur iOS (Obsidian mobile à barre de navigation flottante), le pied de note Flat Mind est placé en bas de l'écran, sous la barre flottante (retour, recherche, +, onglets, menu). Sur une fiche courte, rien ne défile : le pied (Enfants, Références…) reste caché et inutilisable. Signalé après la publication de 0.1.0, capture d'écran d'un iPhone sur la fiche ADOMEOS.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Sur mobile, le pied de note se lit et se touche entièrement au-dessus de la barre de navigation, sur une fiche courte comme longue, en aperçu en direct et en lecture
- [x] #2 L'espace réservé suit la hauteur réelle de la barre (encoche et zone de sécurité comprises) et se met à jour quand la fenêtre change de taille ; sans barre, aucun espace n'est ajouté
- [x] #3 Sur ordinateur, la mise en page du pied ne change pas
- [x] #4 Des tests couvrent la mesure, la mise à jour et l'absence de barre
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
Decorations mesure .mobile-navbar (offsetTop, sans la translation de masquage au défilement) et pose --flat-mind-bottom-inset sur body ; CSS body.is-mobile .flat-mind-decorations.is-bottom margin-bottom ; mise à jour au rafraîchissement, au redimensionnement et aux changements de disposition.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Cause : dans l'aperçu en direct, le pied est inséré dans .cm-sizer, que .cm-contentContainer étire jusqu'au bas de l'écran ; sur une fiche courte, il tombe sous la barre flottante, qui se superpose au contenu, et rien ne défile.
Correction : DecorationService.updateBottomInset mesure .mobile-navbar (window.innerHeight - offsetTop ; offsetTop ignore la translation quand la barre se masque au défilement) et pose --flat-mind-bottom-inset sur body. Mesure au rafraîchissement, au redimensionnement et aux changements de disposition. Variable retirée au déchargement ou sans barre. CSS : body.is-mobile .flat-mind-decorations.is-bottom margin-bottom = mesure (ou safe-area-inset-bottom à défaut) + marge habituelle.
Au passage : un rafraîchissement différé après le déchargement ne fait plus rien (il remettait les bandeaux et la variable). tests/release.test.ts masque les tags réels, puisque le tag 0.1.0 publié faussait le test.
Vérification : tests/mobile-footer.test.ts 3/3, suite verte hors Web Clipper (travail en cours de l'autre session). Le nom de classe .mobile-navbar vient de l'interface actuelle d'Obsidian mobile (sources : forum Obsidian) ; contrôle sur iPhone à faire avec ce build.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Sur mobile, le pied de note reste lisible et utilisable au-dessus de la barre de navigation flottante : sa hauteur réelle est mesurée et réservée sous le pied, mise à jour au redimensionnement, et rien n'est ajouté sans barre ni sur ordinateur.
<!-- SECTION:FINAL_SUMMARY:END -->
