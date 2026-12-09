---
id: TASK-47
title: Mesurer la réactivité de l'explorateur et des fiches sur mobile
status: In Progress
assignee:
  - '@claude'
created_date: '2026-12-09T15:33:00Z'
updated_date: '2026-12-09T16:32:00Z'
labels:
  - stabilisation
  - mobile
  - performance
dependencies:
  - TASK-46
references:
  - TASK-31
  - src/explorer/module.ts
  - src/types/registry.ts
  - src/types/module.ts
  - src/core/references.ts
priority: low
type: spike
ordinal: 46000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Des changements courants de métadonnées invalident le registre des types et peuvent reconstruire l'arborescence. L'audit identifie un coût possible, sans mesure sur téléphone.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Sur le build de recette et un coffre de taille représentative, mesurer l'ouverture et le dépliage de l'arbre, l'ouverture d'un sélecteur de relation et le rafraîchissement après une édition.
- [ ] #2 Consigner le nombre de fiches, l'appareil, la version d'Obsidian et les délais constatés. Distinguer une lenteur observable d'un coût interne sans effet relevé.
- [ ] #3 La conclusion identifie les optimisations qui justifient un ticket et les parcours qui peuvent rester tels quels.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Sonde de mesure (src/core/perf.ts) : délais de calcul et délais jusqu'à l'affichage, inactive par défaut, rien d'écrit.
2. Parcours instrumentés : ouverture de la vue arbre, reconstruction du graphe, rendu, dépliage ; registre des types ; ouverture du sélecteur de relation et recherche ; édition jusqu'aux bandeaux à jour.
3. Commandes démarrer/arrêter et rapport copiable (build, appareil, version d'Obsidian, fiches, types, médiane et max).
4. Mesure sur le build de recette dans le coffre réel : ordinateur, Android, iOS (à faire sur les appareils).
5. Conclusion : optimisations qui justifient un ticket et parcours laissés tels quels.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Préparé (commit TASK-47 partiel) : sonde et commandes « Mesures de réactivité : démarrer ou arrêter » et « … : afficher le rapport ». Le rapport Markdown est à coller ici, une fois par appareil.
Coûts internes repérés dans le code, à confirmer par la mesure :
- chaque metadataCache « resolved » déclenche, après 250 ms, une reconstruction complète du graphe des parents (ParentService.build), en O(fiches + liens) ; l'arbre n'est redessiné que si sa signature change ;
- chaque « changed » invalide le registre des types, reconstruit à la lecture suivante (O(fiches)) ;
- les bandeaux de tous les volets ouverts sont redessinés après 150 ms.
Mesures sur le runtime simulé, non retenues : le faux metadataCache résout chaque lien en parcourant tous les fichiers (O(n²)), donc les délais simulés (≈1,4 s de reconstruction pour 2 323 notes) mesurent le simulateur. Seul le calcul pur reste indicatif : rendu de l'arbre ≈40 ms, registre ≈6 à 18 ms, recherche du sélecteur ≈4 ms pour 2 000 fiches.
Reste à faire sur appareil (AC1 à AC3) : installer le build de recette (npm run package), lancer les mesures dans le coffre réel sur ordinateur, Android et iOS, coller les rapports, puis conclure.
<!-- SECTION:NOTES:END -->
