---
id: TASK-8
title: Éditer des relations plusieurs-à-plusieurs avec inverse optionnel
status: To Do
assignee: []
created_date: '2026-12-05T10:57:00Z'
labels:
  - relations
milestone: m-1
dependencies:
  - TASK-6
documentation:
  - README.md
priority: medium
type: feature
ordinal: 8000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Une citation doit pouvoir désigner plusieurs personnes et plusieurs sources. Les liens métier doivent être compréhensibles depuis le frontmatter de chaque fiche.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Une relation déclarée avec un type cible accepte plusieurs notes compatibles, et une cible peut être liée depuis plusieurs fiches.
- [ ] #2 Si l'inverse est activé, chaque ajout ou retrait met à jour le champ inverse écrit dans le frontmatter des notes concernées.
- [ ] #3 Avec l'inverse désactivé, aucune propriété inverse n'est écrite sur les cibles.
- [ ] #4 Une répétition ne duplique pas un lien. Une cible absente ou un échec d'écriture est signalé et l'opération reste récupérable.
<!-- AC:END -->
