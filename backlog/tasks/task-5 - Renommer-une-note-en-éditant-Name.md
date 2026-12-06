---
id: TASK-5
title: Renommer une note en éditant Name
status: Done
assignee:
  - '@claude'
created_date: '2026-12-05T10:57:00Z'
updated_date: '2026-12-06T11:03:00Z'
labels:
  - identite
milestone: m-1
dependencies:
  - TASK-2
documentation:
  - README.md
priority: medium
type: feature
ordinal: 5000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Le titre affiché et le nom du fichier évoluent ensemble. Le suffixe d'identité doit survivre au renommage et les liens Obsidian doivent continuer à ouvrir la même note.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Modifier `Name` met à jour le titre affiché et le fichier `<titre> · <id>.md` tout en conservant `id` et le suffixe.
- [x] #2 Les liens Obsidian touchés par le renommage, y compris les liens de frontmatter, continuent d'ouvrir la note.
- [x] #3 Si le nom cible est invalide ou déjà occupé, l'utilisateur reçoit un retour et la note reste dans un état cohérent.
- [x] #4 La règle d'ajout éventuel de l'ancien titre à `aliases` est documentée. La reprise des anciens suffixes système relève de TASK-17.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Vérifier le module Identité existant (src/identity) contre les critères.
2. Tests : renommage par Name, liens du corps et du frontmatter, refus d'un nom invalide ou occupé, attribution d'id.
3. Documenter dans le README la règle des alias et la dépendance au réglage de mise à jour des liens.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Le code du module Identité existait déjà ; aucun changement de code nécessaire. tests/identity.test.ts (4 cas) : renommage en <titre> · <id>.md avec id, corps et alias manuels conservés ; liens de corps et de frontmatter suivis et résolus, texte affiché des liens de frontmatter mis à jour, texte choisi dans le corps conservé ; nom avec /, vide ou déjà occupé refusé avec message et Name rétabli ; note sans id qui reçoit le suivant au premier renommage. La mise à jour des liens repose sur fileManager.renameFile, donc sur le réglage Obsidian « Mettre à jour automatiquement les liens internes » (actif dans le coffre : alwaysUpdateLinks: true). README : ligne Name et décision Alias précisées. La reprise des anciens suffixes système est faite dans TASK-17.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Modifier Name renomme la fiche en <titre> · <id>.md sans toucher à id ni au suffixe. Les liens suivent par le renommage d'Obsidian, et le plugin met à jour le titre affiché des liens de frontmatter. Un nom invalide ou déjà occupé affiche un message et rétablit l'ancien Name. Dans aliases, le nouveau titre remplace l'ancien et les alias manuels restent ; c'est documenté dans le README.
Vérifié par tests/identity.test.ts (4 cas) sur le code existant.
Limite : sans le réglage Obsidian de mise à jour automatique des liens, les liens ne suivent pas ; il est actif dans le coffre.
<!-- SECTION:FINAL_SUMMARY:END -->
