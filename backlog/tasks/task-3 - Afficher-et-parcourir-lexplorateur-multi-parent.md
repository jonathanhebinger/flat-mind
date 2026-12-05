---
id: TASK-3
title: Afficher et parcourir l'explorateur multi-parent
status: To Do
assignee: []
created_date: '2026-12-05T10:57:00Z'
labels:
  - explorateur
milestone: m-0
dependencies:
  - TASK-2
documentation:
  - README.md
priority: high
type: feature
ordinal: 3000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
L'utilisateur veut retrouver ses notes par plusieurs chemins dans un explorateur, tout en gardant un seul fichier Markdown.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Une note à deux parents figure dans les deux branches et cliquer sur l'une ou l'autre occurrence ouvre le même fichier.
- [ ] #2 Les notes sans parent ou sans type restent accessibles. Un cycle ne provoque ni boucle de navigation ni blocage de l'affichage.
- [ ] #3 L'arbre se met à jour après un changement de `Parents` sans redémarrage d'Obsidian.
<!-- AC:END -->
