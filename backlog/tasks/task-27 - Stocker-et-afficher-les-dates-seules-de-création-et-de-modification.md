---
id: TASK-27
title: Stocker et afficher les dates seules de création et de modification
status: Done
assignee:
  - '@claude'
created_date: '2026-12-06T11:20:00Z'
updated_date: '2026-12-06T11:30:00Z'
labels:
  - horodatage
  - presentation
milestone: m-1
dependencies:
  - TASK-11
references:
  - src/timestamps/module.ts
  - src/timestamps/history.ts
  - src/presentation/panel.ts
  - src/presentation/header.ts
documentation:
  - README.md
priority: medium
type: enhancement
ordinal: 26000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Les propriétés Créé le et Modifié le affichent aujourd'hui des instants ISO 8601 UTC. L'utilisateur veut la date civile seule, aussi bien dans la fiche que dans le YAML, tout en conservant l'historique complet déjà demandé.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Créé le est une date civile locale au format `YYYY-MM-DD` et reste stable. Chaque entrée de Modifié le utilise le même format dans une liste chronologique.
- [x] #2 Chaque modification observée conserve sa propre entrée, même si plusieurs modifications ont lieu le même jour. Le résumé et l'historique détaillé affichent uniquement les dates dans le panneau et dans la note.
- [x] #3 La reprise des anciens instants UTC et des anciennes dates-heures locales convertit leurs entrées au jour civil correspondant, en tenant compte du fuseau local près de minuit. Elle garde l'ordre et le nombre d'entrées, préserve les autres données et est réexécutable.
- [x] #4 Les champs personnalisés date, datetime et time continuent de suivre leur modèle. La convention documentée et les tests couvrent notamment plusieurs modifications le même jour et le passage de minuit.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. dates.ts : formatDay (jour civil local) et dayOf (jour civil d'une valeur enregistrée : date, instant UTC, date-heure locale).
2. Horodatage, création, journal et types : Créé le = formatDay ; Modifié le reçoit une entrée par modification observée, sans dédoublonnage par jour.
3. Panneau et en-tête : afficher dayOf.
4. scripts/migrate-timestamps.mjs : instants UTC → jour civil dans le fuseau local (option --tz), dates-heures locales → leur jour ; ordre et nombre gardés, rejouable.
5. Tests (même jour, minuit, reprise) ; README ; reprise du coffre sur copie puis sur le coffre avec sauvegarde.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Tests (tests/timestamps.test.ts) en heures locales, indépendants du fuseau : création stable, trois modifications le même jour gardées (dont deux avant l'écriture différée), passage 23:59:59 → 00:00:01, reprise Paris et New York près de minuit, champ datetime personnalisé intact, rejouable ; panneau et en-tête n'affichent que des dates. Coffre : copie vérifiée (212 valeurs dans 96 notes, seules Créé le et les entrées de Modifié le changent, nombre d'entrées égal), puis reprise du coffre identique à la copie ; sauvegarde dans le scratchpad (t27-backup).
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Créé le et chaque entrée de Modifié le sont désormais des dates civiles locales AAAA-MM-JJ (formatDay), écrites par l'horodatage, la création de fiche, le journal et la création de type. Chaque modification observée ajoute sa propre entrée, sans dédoublonnage par jour. Le panneau et l'en-tête de la note affichent le jour (dayOf), y compris pour des valeurs anciennes pas encore reprises. scripts/migrate-timestamps.mjs ramène les instants UTC au jour du fuseau local (option --tz) et les dates-heures locales à leur jour ; il garde l'ordre et le nombre d'entrées et peut être relancé. Coffre repris : 212 valeurs dans 96 notes. Les champs date, datetime et time des types gardent leur format. Point d'attention : l'ancienne version du plugin, encore chargée dans Obsidian, écrit des instants UTC jusqu'au rechargement ; relancer la reprise après.
<!-- SECTION:FINAL_SUMMARY:END -->
