---
id: TASK-6
title: Définir des types de notes et hériter de leurs champs
status: To Do
assignee: []
created_date: '2026-12-05T10:57:00Z'
updated_date: '2026-12-05T11:32:00Z'
labels:
  - types
milestone: m-1
dependencies:
  - TASK-1
documentation:
  - README.md
priority: medium
type: feature
ordinal: 6000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Les fiches Source, Citation et Personne doivent pouvoir partager un modèle de base tout en déclarant leurs propres propriétés dans des notes de définition.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Un type est enregistré dans `Type` et peut étendre un autre type via `Extends`. Les champs hérités et propres au type sont disponibles.
- [ ] #2 Les modèles distinguent `bool`, `number`, `text`, `date`, `datetime`, `time` et `select`. Ils prennent en charge le texte multiligne ou URL, les listes de texte libre et de `datetime`, ainsi que les sélections simples et multiples.
- [ ] #3 Une fiche peut être enregistrée avec des champs vides. Les valeurs renseignées sont lisibles dans son frontmatter.
- [ ] #4 Les définitions existantes `Type`, `Extends` et `Fields` sont couvertes par des exemples représentatifs. Un cycle ou un modèle manquant donne un retour exploitable.
- [ ] #5 Un aller-retour YAML préserve la distinction entre vide, `false` et `0`, le nombre décimal, une date civile, un `datetime` local, une heure écrite comme texte et les valeurs multiples.
<!-- AC:END -->
