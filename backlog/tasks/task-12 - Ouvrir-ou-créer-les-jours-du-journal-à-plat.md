---
id: TASK-12
title: Ouvrir ou créer les jours du journal à plat
status: To Do
assignee: []
created_date: '2026-12-05T10:57:00Z'
labels:
  - journal
milestone: m-2
dependencies:
  - TASK-1
documentation:
  - README.md
priority: medium
type: feature
ordinal: 12000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Le journal doit être utilisable avec les autres modules désactivés et reprendre la convention d'un dossier `☀️ Journal` avec toutes les notes de période au même niveau.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Le raccourci `Aujourd'hui` ouvre la note du jour ou la crée une seule fois depuis son template.
- [ ] #2 Précédent et Suivant visent le jour calendaire voisin et créent sa note si elle manque.
- [ ] #3 La fiche porte son type et sa période explicite dans le frontmatter et reste identifiable après un renommage. Son fichier est directement sous `☀️ Journal` et son titre initial suit `YYYY-MM-DD`.
- [ ] #4 Une seconde commande visant le même jour ouvre le même fichier. Le parcours fonctionne avec l'explorateur et les fiches documentaires désactivés.
<!-- AC:END -->
