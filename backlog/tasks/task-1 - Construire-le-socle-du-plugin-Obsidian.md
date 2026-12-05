---
id: TASK-1
title: Construire le socle du plugin Obsidian
status: In Progress
assignee:
  - '@claude'
created_date: '2026-12-05T10:56:00Z'
updated_date: '2026-12-05T11:30:00Z'
labels:
  - socle
milestone: m-0
dependencies: []
documentation:
  - README.md
priority: high
type: chore
ordinal: 1000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Le dépôt contient le cadrage. Le premier incrément doit fournir un plugin installable et un point de départ pour les modules activables.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Le projet produit un plugin que l'on peut charger dans un coffre de test Obsidian depuis un clone du dépôt.
- [ ] #2 Le premier module peut être activé et désactivé ; sa désactivation retire ses commandes, vues et abonnements.
- [ ] #3 Le README indique les commandes de construction et les étapes pour vérifier le chargement dans un coffre de test.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Projet TypeScript + esbuild + vitest, manifest flat-mind.
2. Registre de modules activables (Component par module) : commandes, vues, ruban et abonnements retirés à la désactivation.
3. Onglet de réglages avec un interrupteur par module.
4. Script de déploiement vers le dossier plugin du coffre de test (variable d'environnement ou fichier local ignoré).
5. README : commandes de construction et vérification du chargement.
<!-- SECTION:PLAN:END -->
