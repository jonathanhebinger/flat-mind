---
id: TASK-6
title: Définir des types de notes et hériter de leurs champs
status: To Do
assignee: []
created_date: '2026-12-05T10:57:00Z'
updated_date: '2026-12-05T11:46:00Z'
labels:
  - types
milestone: m-1
dependencies:
  - TASK-1
  - TASK-16
documentation:
  - README.md
priority: medium
type: feature
ordinal: 6000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Une note de type décrit les propriétés de ses fiches. Citation sert de premier cas concret. Un modèle commun devient utile lorsqu'au moins deux types réutilisent effectivement les mêmes champs.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Une note de définition permet de configurer un type autonome, référencé par `Type` sur une fiche. Une fiche Citation fonctionne avec ce type et les conventions fournies par le plugin.
- [ ] #2 Les modèles distinguent `bool`, `number`, `text`, `date`, `datetime`, `time` et `select`. Ils prennent en charge le texte multiligne ou URL, les listes de texte libre et de `datetime`, ainsi que les sélections simples et multiples.
- [ ] #3 Une fiche peut être enregistrée avec des champs vides. Les valeurs renseignées sont lisibles dans son frontmatter.
- [ ] #4 Si deux types ont besoin des mêmes définitions, un seul modèle parent via `Extends` suffit. Le besoin est illustré par ces deux types, et un modèle absent ou un cycle donne un retour exploitable.
- [ ] #5 Un aller-retour YAML préserve la distinction entre vide, `false` et `0`, le nombre décimal, une date civile, un `datetime` local, une heure écrite comme texte et les valeurs multiples.
<!-- AC:END -->
