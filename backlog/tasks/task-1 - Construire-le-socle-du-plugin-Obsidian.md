---
id: TASK-1
title: Construire le socle du plugin Obsidian
status: Done
assignee:
  - '@claude'
created_date: '2026-12-05T10:56:00Z'
updated_date: '2026-12-06T10:52:00Z'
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
- [x] #1 Le projet produit un plugin que l'on peut charger dans un coffre de test Obsidian depuis un clone du dépôt.
- [x] #2 Le premier module peut être activé et désactivé ; sa désactivation retire ses commandes, vues et abonnements.
- [x] #3 Le README indique les commandes de construction et les étapes pour vérifier le chargement dans un coffre de test.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Projet TypeScript + esbuild + vitest, manifest flat-mind.
2. Registre de modules activables (Component par module) : commandes, vues, ruban et abonnements retirés à la désactivation.
3. Onglet de réglages avec un interrupteur par module.
4. Script de déploiement vers le dossier plugin du coffre de test (variable d'environnement ou fichier local ignoré).
5. README : commandes de construction et vérification du chargement.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Modules : explorer, identity, types, presentation (requiert types), timestamps, journal. Chaque module est un Component enfant du plugin ; sa désactivation retire commandes (Plugin.removeCommand), vues (detach + unregisterView), icônes du ruban et événements.
Vérifié par tests/socle.test.ts (runtime Obsidian simulé) : désactivation/réactivation à chaud, dépendance Présentation→Types, persistance du réglage.
Build : npm run build ; déployé dans C:/Users/jonat/Desktop/My/.obsidian/plugins/flat-mind via npm run deploy.
Reste à confirmer dans Obsidian : chargement réel du plugin (critère 1).

Critère 1 confirmé par l'utilisateur le 2026-12-06 : le plugin, construit depuis un worktree propre du dépôt et déployé par scripts/deploy.mjs, se charge dans le coffre C:/Users/jonat/Desktop/My.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Socle du plugin Obsidian Flat Mind : projet TypeScript avec esbuild et vitest, manifest flat-mind, registre de modules activables (explorer, identity, types, presentation, timestamps, journal). Désactiver un module retire ses commandes, vues, icônes du ruban et abonnements ; Présentation dépend de Types. Onglet de réglages avec un interrupteur par module, script de déploiement vers le dossier du plugin, README avec construction et vérification du chargement.
Vérifié par tests/socle.test.ts (désactivation et réactivation à chaud, dépendance, persistance) et par le chargement réel dans le coffre, confirmé par l'utilisateur.
<!-- SECTION:FINAL_SUMMARY:END -->
