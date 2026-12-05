---
id: TASK-21
title: Lister les types dans un onglet dédié
status: To Do
assignee: []
created_date: '2026-12-05T12:06:00Z'
labels:
  - types
  - presentation
milestone: m-1
dependencies:
  - TASK-6
priority: medium
ordinal: 20000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Les notes de définition de type sont rangées sous System › Types et se mêlent aux notes dans l'explorateur. Pour configurer ses quelques types puis écrire au quotidien, l'utilisateur veut un onglet à part qui rassemble les types du coffre et sert de point d'entrée vers leur définition et leurs fiches, sans parcourir l'arbre.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Un onglet latéral distinct de l'explorateur liste tous les types définis dans le coffre. Il s'ouvre par une commande et une icône du ruban.
- [ ] #2 Chaque type affiche son nom, son type parent éventuel (`Extends`) et le nombre de fiches qui le portent dans `Type`. Un clic ouvre la note de définition du type.
- [ ] #3 Un type peut être déplié pour lister ses fiches et propose de créer une nouvelle fiche de ce type par le parcours de création habituel.
- [ ] #4 La liste se met à jour sans redémarrage quand un type est créé, renommé ou supprimé. Un type dont la définition a un problème (modèle parent absent, cycle) est signalé dans la liste.
- [ ] #5 L'onglet fonctionne avec l'explorateur désactivé et disparaît avec le module Types et relations.
<!-- AC:END -->
