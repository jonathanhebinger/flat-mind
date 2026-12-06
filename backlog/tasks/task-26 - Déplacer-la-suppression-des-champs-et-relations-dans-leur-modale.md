---
id: TASK-26
title: Déplacer la suppression des champs et relations dans leur modale
status: Done
assignee:
  - '@claude'
created_date: '2026-12-06T11:04:00Z'
updated_date: '2026-12-06T11:26:00Z'
labels:
  - types
  - presentation
milestone: m-1
dependencies:
  - TASK-15
references:
  - src/presentation/panel.ts
  - src/types/ui.ts
priority: medium
type: enhancement
ordinal: 25000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Dans la définition d'un type, chaque champ ou relation propre affiche actuellement une corbeille dans la liste. Regrouper l'édition et la suppression dans la même modale pour alléger la liste et identifier clairement la définition concernée.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Les lignes de la définition du type ouvrent la modale d'édition du champ ou de la relation. Les corbeilles de ces lignes sont retirées.
- [x] #2 La modale d'édition d'une définition propre au type propose une action distincte « Supprimer ». La confirmation existante nomme le champ ou la relation. Annuler laisse la définition intacte.
- [x] #3 Confirmer retire la définition du type et actualise la liste. Les valeurs et liens déjà saisis dans les fiches sont conservés.
- [x] #4 La suppression est accessible dans la modale du type propriétaire. Depuis un type enfant, une ligne héritée indique son origine et ne permet pas de supprimer la définition sur le type enfant.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Retirer les corbeilles des lignes Champs et Relations du panneau.
2. Modale : bouton « Supprimer » quand elle est ouverte depuis le type propriétaire ; confirmation qui nomme le champ ou la relation.
3. TypesModule.deleteField : retire l'entrée de Fields ; pour une relation avec inverse, le champ en retour perd son Inverse (comme un inverse retiré dans la modale). Valeurs des fiches inchangées.
4. Depuis un sous-type : origine affichée, pas de suppression.
5. Tests DOM.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Tests DOM (tests/field-modal.test.ts, describe TASK-26) : lignes sans corbeille, Supprimer → confirmation nommant la relation, Annuler laisse le fichier identique, confirmer retire l'entrée de Fields, la liste se met à jour, le champ en retour perd Inverse et la fiche garde sa clé ; ouverte depuis un sous-type, pas de bouton Supprimer et origine indiquée.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Les lignes Champs et Relations de la définition du type n'ont plus de corbeille : un clic ouvre la modale. Ouverte depuis le type propriétaire, elle propose « Supprimer » (bouton d'avertissement) avec une confirmation qui nomme le champ ou la relation et sa clé. TypesModule.deleteField retire l'entrée de Fields. Pour une relation avec inverse, le champ en retour perd son Inverse, comme quand on retire l'inverse dans la modale, au lieu de garder un inverse vers une clé absente. Les valeurs des fiches ne sont jamais réécrites. Ouverte depuis un sous-type, la modale indique où supprimer le champ hérité. Vérifié par 2 tests DOM ; suite au vert hors 2 tests clipper de l'autre session.
<!-- SECTION:FINAL_SUMMARY:END -->
