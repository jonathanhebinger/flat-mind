---
id: TASK-15
title: Créer et modifier les définitions de champs dans une modale
status: Done
assignee:
  - '@claude'
created_date: '2026-12-05T11:32:00Z'
updated_date: '2026-12-06T11:19:00Z'
labels:
  - types
  - presentation
milestone: m-1
dependencies:
  - TASK-6
  - TASK-8
documentation:
  - README.md
priority: medium
type: feature
ordinal: 15000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
L'édition d'un modèle doit avoir sa propre interface, accessible depuis la gestion du type. La création et la configuration d'une propriété sont des actions distinctes de la saisie de ses valeurs dans les fiches.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Une modale permet de créer ou modifier la définition d'un champ. Elle propose un libellé, une clé YAML et un type, vérifie l'unicité de la clé parmi les champs du modèle et maintient cette clé lorsque le libellé change.
- [x] #2 La modale affiche les réglages pertinents pour le type, dont le format texte, les options et la cardinalité d'une sélection, ainsi que le type cible et l'inverse d'une relation.
- [x] #3 Un champ hérité indique son type d'origine. La modification de sa définition s'ouvre depuis ce type.
- [x] #4 Valider enregistre la définition du type. Annuler laisse ce type inchangé. Un changement incompatible est signalé et préserve les valeurs existantes dans les fiches.
- [x] #5 Un clic sur une ligne de la liste des champs ou des relations du type ouvre la modale avec la définition existante. Modifier un libellé, des choix de sélection ou le réglage d'une relation enregistre le changement sur le type.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Logique pure (src/types/definitions.ts) : brouillon de champ, clé proposée, validation (clé unique dans le type, ses parents et sous-types ; clé réservée ; choix ; cible), changements incompatibles d'après les valeurs des fiches.
2. TypesModule.saveField : remplacement en place ou ajout, clés inconnues conservées, inverse tenu des deux côtés (création, choix d'un champ existant, retrait, symétrique).
3. FieldDefinitionModal : libellé, clé, type, réglages selon le type, messages, Annuler/Enregistrer, confirmation d'un changement incompatible. Remplace AddFieldModal et AddRelationModal.
4. Panneau : lignes Champs et Relations cliquables, champ hérité ouvert sur son type d'origine.
5. Tests par le DOM de la modale et du panneau.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Nouveaux fichiers : src/types/definitions.ts (logique), src/types/field-modal.ts (modale). TypesModule.saveField et openFieldModal remplacent addField, addRelation et les fenêtres AddFieldModal et AddRelationModal ; les commandes et boutons du panneau ouvrent la nouvelle modale.
Choix : la clé est modifiable seulement à la création, puis figée (le libellé peut changer). L'unicité porte sur les champs du type résolu et de ses sous-types. Un changement incompatible est détecté sur les valeurs que l'ancienne définition lisait et que la nouvelle ne lit plus ; il demande un second clic et ne réécrit aucune fiche. Retirer ou remplacer un inverse retire l'Inverse du champ en retour.
tests/field-modal.test.ts (5 cas, pilotés par le DOM) : clé proposée puis unique, clé figée et Annuler sans écriture, réglages affichés selon le type et inverse créé ou symétrique, changement incompatible signalé puis confirmé sans toucher la fiche, clic sur une ligne (héritée ou relation) qui ouvre la modale et enregistre la cardinalité ou le retrait de l'inverse. Suite complète 92/94, les 2 échecs étant les tests Web Clipper non commités.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Une modale crée et modifie les définitions de champs : libellé, clé YAML proposée puis figée, type, réglages propres au type (texte multiligne ou URL, choix et cardinalité d'une sélection, type cible et inverse d'une relation : absent, existant, nouveau ou symétrique). La clé est vérifiée unique dans le modèle. Enregistrer écrit le type ; Annuler ne change rien. Un changement incompatible est signalé avec les fiches concernées et demande confirmation ; les valeurs restent dans les fiches.
Dans le panneau, un clic sur une ligne de Champs ou de Relations ouvre la modale, sur le type d'origine pour un champ hérité. Elle remplace les deux anciennes fenêtres d'ajout.
Vérifié par tests/field-modal.test.ts (5 cas).
<!-- SECTION:FINAL_SUMMARY:END -->
