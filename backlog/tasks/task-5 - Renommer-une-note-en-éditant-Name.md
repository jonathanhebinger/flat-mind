---
id: TASK-5
title: Renommer une note en éditant Name
status: To Do
assignee: []
created_date: '2026-12-05T10:57:00Z'
updated_date: '2026-12-05T11:46:00Z'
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
- [ ] #1 Modifier `Name` met à jour le titre affiché et le fichier `<titre> · <id>.md` tout en conservant `id` et le suffixe.
- [ ] #2 Les liens Obsidian touchés par le renommage, y compris les liens de frontmatter, continuent d'ouvrir la note.
- [ ] #3 Si le nom cible est invalide ou déjà occupé, l'utilisateur reçoit un retour et la note reste dans un état cohérent.
- [ ] #4 La règle d'ajout éventuel de l'ancien titre à `aliases` est documentée. La reprise des anciens suffixes système relève de TASK-17.
<!-- AC:END -->
