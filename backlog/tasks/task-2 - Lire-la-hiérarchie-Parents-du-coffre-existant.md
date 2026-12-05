---
id: TASK-2
title: Lire la hiérarchie Parents du coffre existant
status: To Do
assignee: []
created_date: '2026-12-05T10:57:00Z'
labels:
  - explorateur
milestone: m-0
dependencies:
  - TASK-1
documentation:
  - README.md
priority: high
type: feature
ordinal: 2000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Le coffre mêle le frontmatter de l'ancien plugin et des champs au singulier. L'explorateur doit afficher les notes existantes dès le premier chargement, en préservant leurs données.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Une note avec plusieurs liens dans `Parents` est rattachée à chaque note cible, y compris si le lien comporte un alias.
- [ ] #2 Lorsque les deux champs coexistent, `Parents` fait foi. Les notes anciennes qui portent seulement `Parent` restent lisibles. Un `Parents` explicitement vide reste vide.
- [ ] #3 Une cible absente est gérée sans interrompre la lecture. `Children` ou `DerivedRelations` ne créent pas de liens de parenté supplémentaires.
- [ ] #4 Deux notes système qui partagent `id: 0` sont distinguées par leurs fichiers. Le chargement ne réécrit aucun fichier.
<!-- AC:END -->
