---
id: TASK-15
title: Créer et modifier les définitions de champs dans une modale
status: To Do
assignee: []
created_date: '2026-12-05T11:32:00Z'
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
- [ ] #1 Une modale permet de créer ou modifier la définition d'un champ. Elle propose un libellé, une clé YAML et un type, vérifie l'unicité de la clé parmi les champs du modèle et maintient cette clé lorsque le libellé change.
- [ ] #2 La modale affiche les réglages pertinents pour le type, dont le format texte, les options et la cardinalité d'une sélection, ainsi que le type cible et l'inverse d'une relation.
- [ ] #3 Un champ hérité indique son type d'origine. La modification de sa définition s'ouvre depuis ce type.
- [ ] #4 Valider enregistre la définition du type. Annuler laisse ce type inchangé. Un changement incompatible est signalé et préserve les valeurs existantes dans les fiches.
<!-- AC:END -->
