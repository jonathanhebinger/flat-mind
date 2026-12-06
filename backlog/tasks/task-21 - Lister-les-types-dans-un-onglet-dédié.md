---
id: TASK-21
title: Lister les types dans un onglet dédié
status: Done
assignee:
  - '@claude'
created_date: '2026-12-05T12:06:00Z'
updated_date: '2026-12-06T11:44:00Z'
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
- [x] #1 Un onglet latéral distinct de l'explorateur liste tous les types définis dans le coffre. Il s'ouvre par une commande et une icône du ruban.
- [x] #2 Chaque type affiche son nom, son type parent éventuel (`Extends`) et le nombre de fiches qui le portent dans `Type`. Un clic ouvre la note de définition du type.
- [x] #3 Un type peut être déplié pour lister ses fiches et propose de créer une nouvelle fiche de ce type par le parcours de création habituel.
- [x] #4 La liste se met à jour sans redémarrage quand un type est créé, renommé ou supprimé. Un type dont la définition a un problème (modèle parent absent, cycle) est signalé dans la liste.
- [x] #5 L'onglet fonctionne avec l'explorateur désactivé et disparaît avec le module Types et relations.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. TypesView (src/types/view.ts) enregistrée par le module Types : ruban et commande, onglet à gauche.
2. Chaque type : nom (ouvre la définition), type étendu, nombre de fiches dont Type le désigne, erreurs de définition signalées.
3. Dépliage : fiches du type et « Nouvelle fiche » par CreateNoteModal, type présélectionné (option type).
4. Rafraîchissement sur changed/create/delete/rename ; détachée à l'arrêt du module ; indépendante de l'explorateur.
5. Tests DOM, README.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Tests DOM (tests/types-view.test.ts, 4), explorateur désactivé : liste triée avec type étendu, compte des fiches et type parent absent signalé ; clic → définition ouverte ; dépliage → fiches, clic → fiche ouverte ; Nouvelle fiche → modale avec le type présélectionné, fiche créée avec ce Type et compte mis à jour ; création, changement de Name, renommage de fichier, cycle signalé et suppression reflétés sans redémarrage ; onglet détaché à l'arrêt du module Types. Le faux coffre de test gagne vault.delete.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Nouvel onglet latéral Types (src/types/view.ts), enregistré par le module Types et relations : il fonctionne sans l'explorateur et disparaît avec le module. Il s'ouvre par l'icône du ruban ou la commande « Ouvrir l'onglet des types ». Chaque type affiche son nom (qui ouvre sa définition), le type qu'il étend et le nombre de fiches dont Type le désigne ; les erreurs de définition (parent absent, cycle) y sont signalées. Déplié, un type liste ses fiches et propose « Nouvelle fiche », qui ouvre la modale de création habituelle avec ce type présélectionné (nouvelle option type de openCreateModal). La liste se redessine sur changed, create, delete et rename. Vérifié par 4 tests DOM ; pas encore vu dans Obsidian.
<!-- SECTION:FINAL_SUMMARY:END -->
