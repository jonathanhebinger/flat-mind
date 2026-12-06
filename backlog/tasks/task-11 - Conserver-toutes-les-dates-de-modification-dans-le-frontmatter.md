---
id: TASK-11
title: Conserver toutes les dates de modification dans le frontmatter
status: Done
assignee:
  - '@claude'
created_date: '2026-12-05T10:57:00Z'
updated_date: '2026-12-06T11:08:00Z'
labels:
  - horodatage
milestone: m-1
dependencies:
  - TASK-6
documentation:
  - README.md
priority: medium
type: feature
ordinal: 11000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
L'utilisateur veut disposer de l'historique des horodatages à l'intérieur de la note. Les deux propriétés sont `Créé le` et `Modifié le`.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 `Créé le` enregistre l'horodatage de création d'une nouvelle fiche et reste stable lors des modifications suivantes.
- [x] #2 `Modifié le` conserve une liste chronologique complète des modifications de contenu observées, propriétés et corps compris. Une modification ajoute une entrée et conserve les entrées précédentes.
- [x] #3 L'écriture de l'historique ne déclenche pas d'entrée supplémentaire. La reprise des valeurs déjà présentes est définie et vérifiée.
- [x] #4 Le champ `Créé le` et chaque élément de `Modifié le` sont des horodatages ISO 8601 en UTC. Ces deux champs gérés par le plugin sont visibles en lecture seule.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Vérifier le module Horodatage existant contre les critères.
2. Écrire Créé le et Modifié le en instants ISO 8601 UTC à la seconde (le module écrivait l'heure locale à la minute) ; garder l'heure locale pour les champs datetime et les templates.
3. Reprise : script ponctuel scripts/migrate-timestamps.mjs pour les valeurs locales déjà écrites ; Créé le manquant pris sur la date du fichier.
4. Tests : création, historique complet et ordonné, pas d'entrée due à l'écriture, reprise, lecture seule dans le panneau. Copie du coffre, puis coffre.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Écart corrigé : le module écrivait l'heure locale à la minute (2026-12-06T11:55), contrairement au README et au critère 4. Nouveau formatInstant (toISOString à la seconde, suffixe Z) pour Créé le (création de fiche, de type, de note de journal, reprise depuis ctime) et chaque entrée de Modifié le ; normalizeInstant pour l'affichage et la déduplication. Deux modifications dans la même seconde ne font qu'une entrée.
Reprise : scripts/migrate-timestamps.mjs convertit les valeurs locales AAAA-MM-JJTHH:mm en UTC selon le fuseau de la machine (Europe/Paris). Copie du coffre : 211 valeurs dans 96 notes, diff limité à ces lignes, rejeu sans changement ; coffre traité ensuite, identique à la copie. Sauvegarde temporaire : scratchpad ts-backup.
Remarque : les 96 Créé le valent 2026-12-06T10:55:00Z, instant de l'intervention de TASK-17, pas la création réelle des notes ; l'information d'origine n'existait plus.
tests/timestamps.test.ts (5 cas) ; suite complète 70/72, les 2 échecs étant les tests Web Clipper non commités.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Créé le et Modifié le sont des instants ISO 8601 UTC à la seconde (2026-12-06T10:55:00Z). Créé le est posé à la création et ne bouge plus. Modifié le reçoit une entrée par modification observée, du corps comme des propriétés, et garde les précédentes ; l'écriture de l'historique n'en ajoute pas. Le panneau affiche les deux en lecture seule.
Reprise : les valeurs locales déjà écrites sont converties par scripts/migrate-timestamps.mjs, vérifié sur une copie puis appliqué au coffre (96 notes) ; une fiche sans Créé le le reçoit depuis la date du fichier.
Vérifié par tests/timestamps.test.ts (5 cas).
À noter : le plugin chargé dans Obsidian écrit l'ancien format tant qu'il n'est pas rechargé ; le script peut être rejoué.
<!-- SECTION:FINAL_SUMMARY:END -->
