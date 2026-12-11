---
id: TASK-55
title: Actualiser les propriétés quand un bouton garde le focus sur mobile
status: Done
assignee:
  - '@claude'
created_date: '2026-12-11T20:56:00Z'
updated_date: '2026-12-11T20:56:00Z'
labels:
  - bug
  - presentation
  - mobile
dependencies: []
priority: high
ordinal: 54000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Sur mobile au moins, le panneau des propriétés et les bandeaux de la note ne se mettent pas toujours à jour après une modification. Ils remettent leur actualisation à plus tard tant que le focus est chez eux, pour ne pas écraser une saisie. Or sur mobile un bouton, une puce ou un libellé touché garde le focus, et Obsidian le rend au bouton d'origine à la fermeture d'une fenêtre de choix : l'actualisation attend alors un changement de focus qui peut ne jamais venir. Signalé à la recette avant la release 0.1.0.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Le panneau et les bandeaux s'actualisent après une modification même si un bouton, un lien, une puce ou une case à cocher garde le focus
- [x] #2 Pendant une saisie dans un champ de texte, une liste déroulante ou une zone éditable, l'actualisation attend la sortie du champ, puis a lieu
- [x] #3 Après une actualisation, le focus revient sur le contrôle équivalent, pour la navigation au clavier
- [x] #4 Des tests reproduisent le cas : ils échouent avec l'ancienne règle et passent avec la nouvelle
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
editingWithin (seuls les champs de saisie bloquent) et rememberFocus dans src/ui/a11y.ts ; utilisés par PropertiesView et Decorations.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Cause : PropertiesView.requestRender et Decorations.decorate différaient l'actualisation dès que document.activeElement était dans leur conteneur. Sur mobile, le bouton touché garde le focus, et Obsidian le lui rend à la fermeture des fenêtres de choix (relation, date, sélection) ; la modification arrive alors pendant que le focus y est, et rien ne se redessine avant un focusout qui peut ne jamais venir.
Correction : editingWithin(container) ne compte que les champs de saisie (input texte, textarea, select, contenteditable). rememberFocus remet le focus sur le contrôle équivalent (même balise et aria-label, ou même texte) après le rendu.
Vérification : tests/refresh-focus.test.ts, 4 tests TASK-55 ; avec l'ancienne règle, 3 échouent. Contrôle sur appareil Android ou iOS non fait.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Le panneau des propriétés et les bandeaux de la note s'actualisent après une modification même quand un bouton, une puce ou un libellé garde le focus, ce qui arrive sur mobile et après une fenêtre de choix. Seule une saisie en cours dans un champ diffère l'actualisation. Le focus revient ensuite sur le contrôle équivalent.
<!-- SECTION:FINAL_SUMMARY:END -->
