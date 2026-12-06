---
id: TASK-6
title: Définir des types de notes et hériter de leurs champs
status: Done
assignee:
  - '@claude'
created_date: '2026-12-05T10:57:00Z'
updated_date: '2026-12-06T10:25:00Z'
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
- [x] #1 Une note de définition permet de configurer un type autonome, référencé par `Type` sur une fiche. Une fiche Citation fonctionne avec ce type et les conventions fournies par le plugin.
- [x] #2 Les modèles distinguent `bool`, `number`, `text`, `date`, `datetime`, `time` et `select`. Ils prennent en charge le texte multiligne ou URL, les listes de texte libre et de `datetime`, ainsi que les sélections simples et multiples.
- [x] #3 Une fiche peut être enregistrée avec des champs vides. Les valeurs renseignées sont lisibles dans son frontmatter.
- [x] #4 Si deux types ont besoin des mêmes définitions, un seul modèle parent via `Extends` suffit. Le besoin est illustré par ces deux types, et un modèle absent ou un cycle donne un retour exploitable.
- [x] #5 Un aller-retour YAML préserve la distinction entre vide, `false` et `0`, le nombre décimal, une date civile, un `datetime` local, une heure écrite comme texte et les valeurs multiples.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Réécrire le modèle de types selon la convention TASK-16 : type reconnu par Fields, champs Key/Name/Type/Multiple + options (Multiline, URL, Values, Target, Inverse), Header en liste de clés, Template, Extends.
2. Lecture des valeurs par sorte de champ (values.ts) sans réécriture : vide, valide, invalide avec raison.
3. Héritage Extends : chaîne résolue, parent absent, parent sans Fields, cycle signalés.
4. Porter création, relations inverses, panneau, en-tête et modales sur ce modèle ; retirer méta-type, ChildType et Relations.
5. Tests : fixture Citation du README, toutes les sortes, héritage Livre/Podcast → Source, aller-retour YAML.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Vérification : tsc sans erreur ; tests/types.test.ts 7/7 (fixture Citation du README, création à champs vides + template + inverse écrit sur la Personne, toutes les sortes et options, définitions invalides, Livre/Podcast étendant Source avec parent absent, parent sans Fields et cycle, aller-retour YAML vide/false/0/décimal/date/datetime/heure texte/listes). Suite complète 53/55 : les 2 échecs sont les tests Web Clipper non commités d'une autre session, qui supposent l'ancien sens de token et Options.Values.
Coffre réel : les notes de type actuelles (Citations, Concepts, Idées, Notes, Personnes, Sources…) sont reconnues par Fields ; leurs anciens blocs Relations et Options.Values sont signalés comme à reprendre, attendu jusqu'à TASK-17.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Modèle de types réécrit selon la convention TASK-16. Une note de type se reconnaît à Fields ; chaque champ a Key, Name, Type (bool, number, text, date, datetime, time, select, relation), Multiple et ses options (Multiline, URL, Values, Target, Inverse) ; Header est une liste de clés ; Template et Extends sont optionnels. Les valeurs sont lues par sorte de champ sans réécriture : vide, valide ou invalide avec une raison affichée dans le panneau. Extends résout une chaîne d'héritage et signale parent absent, parent sans Fields et cycle. Création (champs vides : null ou []), relations inverses, panneau, en-tête et modales portés sur ce modèle ; méta-type, ChildType et Relations retirés.
Vérifié par tsc et tests/types.test.ts (7 cas).
Suites : le coffre réel garde l'ancien format jusqu'à TASK-17 ; le Web Clipper d'une autre session doit s'adapter (token = clé, Values au premier niveau).
<!-- SECTION:FINAL_SUMMARY:END -->
