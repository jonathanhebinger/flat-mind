---
id: TASK-33
title: Synchroniser les relations inverses à la création et au changement de type
status: Done
assignee:
  - '@claude'
created_date: '2026-12-09T15:32:00Z'
updated_date: '2026-12-09T15:50:00Z'
labels:
  - stabilisation
  - relations
  - types
dependencies: []
references:
  - TASK-8
  - TASK-28
  - src/types/relation-sync.ts
  - src/types/module.ts
  - src/types/creation.ts
priority: high
type: bug
ordinal: 32000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
L'audit a reproduit trois écarts dans le frontmatter. Un inverse simple accepte deux liens, un changement de Type laisse un inverse obsolète, et une relation préremplie par un template ne produit pas son inverse.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Créer une fiche depuis un template qui préremplit une relation valide écrit le lien inverse prévu et conserve les données du template.
- [x] #2 Une modification de Type retire les inverses des relations qui cessent de s'appliquer et synchronise celles du nouveau type. Les anciennes valeurs saisies restent consultables si elles ne sont plus typées.
- [x] #3 Lorsqu'un inverse simple est déjà occupé, l'utilisateur voit le conflit avant tout remplacement. Annuler préserve les fiches liées. Si le remplacement est proposé et confirmé, tous les côtés sont cohérents.
- [x] #4 La réparation signale les inverses orphelins et les conflits de cardinalité avec les fiches concernées. Le diagnostic préserve les liens existants. L'ajout d'un inverse manquant reste possible quand son sens est sans ambiguïté.
- [x] #5 Les tests couvrent les trois reproductions et préservent les parcours de relation n-m, symétrique et sans inverse.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. RelationSync : instantané par clé avec la définition du champ ; état vide pour une note créée après le démarrage.
2. Changement de Type : retirer les inverses de l'ancienne relation, écrire ceux de la nouvelle, sans toucher aux valeurs.
3. Inverse simple occupé : confirmation avant écriture ; Remplacer met à jour les trois fiches, Annuler retire le lien ajouté.
4. Réparation : conflits et inverses orphelins signalés, aucun retrait.
5. Tests des trois reproductions et des parcours n-m, symétrique et sans inverse.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Notes nouvelles : vault create, après onLayoutReady, marque la note comme fraîche. Son premier état est comparé à un état vide, ce qui ignore l'indexation du démarrage.
Écho : l'état de référence de la cible est mis à jour avant l'écriture de l'inverse et rétabli en cas d'échec. Avant ce correctif, l'événement changed (synchrone dans les tests) retirait la valeur conservée après un changement de Type.
Nouveau garde-fou : un inverse n'est écrit ou retiré que si le type de la cible porte le champ. Avant, une Personne recevait personnes_livres déclaré sur un sous-type ; c'est désormais signalé.
Orphelin : valeur d'un champ qui ne déclare pas d'Inverse, alors qu'une relation d'un type compatible le désigne comme inverse, sans lien direct en retour.
Vérification : tests/inverses.test.ts 6/6 ; relations et références inchangées ; suite complète 143 réussis, 2 échecs Clipper préexistants.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
La synchronisation des inverses couvre désormais trois cas : les notes créées depuis un template, les changements de Type (anciens inverses retirés, valeurs conservées) et les inverses à une valeur (conflit confirmé avant écriture ; Remplacer ou Annuler laissent les fiches cohérentes). La réparation signale conflits et orphelins sans rien retirer. Un inverse n'est écrit que si le type de la cible porte le champ.
<!-- SECTION:FINAL_SUMMARY:END -->
