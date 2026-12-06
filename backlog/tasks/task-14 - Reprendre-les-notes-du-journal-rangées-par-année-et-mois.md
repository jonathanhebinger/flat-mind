---
id: TASK-14
title: Reprendre les notes du journal rangées par année et mois
status: Done
assignee:
  - '@claude'
created_date: '2026-12-05T10:57:00Z'
updated_date: '2026-12-06T11:12:00Z'
labels:
  - journal
  - reprise
milestone: m-2
dependencies:
  - TASK-12
  - TASK-13
documentation:
  - README.md
priority: medium
type: task
ordinal: 14000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Le coffre utilise déjà une convention quotidienne `année/année-mois/date.md`. Le passage au dossier plat doit reconnaître les notes existantes et éviter de créer une seconde fiche pour la même date.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Une période déjà présente selon l'ancienne convention est détectée avant toute création de note.
- [x] #2 La reprise conserve le Markdown, les propriétés existantes et les liens, et signale les cas où deux fichiers revendiquent la même période.
- [x] #3 Le mode de reprise des anciens chemins est documenté et vérifié sur des notes représentatives avant toute réécriture en masse.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Script ponctuel scripts/migrate-journal.mjs : détecte les notes de jour sans Période (Name ou titre AAAA-MM-JJ), ajoute Période/Début/Fin, les ramène à plat sous le même nom, signale doublons et collisions.
2. Tests sur une fixture représentative (sous-dossiers année/mois, note sans frontmatter, doublon, collision) puis le journal qui retrouve la note reprise.
3. Copie du coffre, puis coffre.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Choix, conforme à la décision « reprise manuelle sans code de compatibilité » : le plugin ne lit que Période et Début. La détection est donc faite par le script de reprise, à lancer avant d'utiliser le journal : une ancienne note de jour reçoit sa période et devient la note que le journal ouvre, au lieu d'en créer une seconde.
tests/migrate-journal.test.ts (4 cas) : notes en année/mois et sans frontmatter reprises, propriétés et corps intacts ; doublon de date et collision de nom signalés sans écriture ; après reprise, findOrCreate renvoie l'ancienne note et les liens dans les deux sens résolvent ; rejeu sans effet ; coffre réel sans doublon.
Coffre : le dossier était déjà à plat depuis TASK-22 ; une seule note concernée (☀️ Journal/2026-03-13 · D.md), qui a reçu Période, Début et Fin. Vérifié sur une copie, puis coffre identique à la copie. Sauvegarde temporaire : scratchpad j-backup.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Reprise des anciennes notes de jour par scripts/migrate-journal.mjs : ajout de Période, Début et Fin, retour à plat sous le même nom de fichier (les liens restent valides), doublons et collisions signalés sans écriture. Le journal retrouve ainsi l'ancienne note au lieu d'en créer une seconde. Mode de reprise documenté dans le README.
Vérifié par tests/migrate-journal.test.ts (4 cas), puis sur une copie du coffre, puis appliqué au coffre (1 note, 2026-03-13 · D).
Limite : une note au format historique ajoutée plus tard n'est reconnue qu'après une nouvelle exécution du script.
<!-- SECTION:FINAL_SUMMARY:END -->
