---
id: TASK-14
title: Reprendre les notes du journal rangées par année et mois
status: To Do
assignee: []
created_date: '2026-12-05T10:57:00Z'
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
- [ ] #1 Une période déjà présente selon l'ancienne convention est détectée avant toute création de note.
- [ ] #2 La reprise conserve le Markdown, les propriétés existantes et les liens, et signale les cas où deux fichiers revendiquent la même période.
- [ ] #3 Le mode de reprise des anciens chemins est documenté et vérifié sur des notes représentatives avant toute réécriture en masse.
<!-- AC:END -->
