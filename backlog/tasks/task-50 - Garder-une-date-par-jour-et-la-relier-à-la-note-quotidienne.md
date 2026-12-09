---
id: TASK-50
title: Garder une date par jour et la relier à la note quotidienne
status: Done
assignee:
  - '@claude'
created_date: '2026-12-09T16:23:00Z'
updated_date: '2026-12-09T16:48:00Z'
labels:
  - horodatage
  - journal
  - presentation
milestone: m-1
dependencies: []
references:
  - TASK-27
  - TASK-37
  - TASK-12
  - src/timestamps/history.ts
  - src/timestamps/module.ts
  - src/presentation/cells.ts
  - src/journal/period.ts
documentation:
  - README.md
priority: medium
type: enhancement
ordinal: 49000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Flat Mind conserve actuellement une entrée par modification, y compris plusieurs entrées le même jour. Le besoin est désormais de retrouver les jours où une fiche a été créée ou modifiée, puis d’ouvrir la note de journal du jour depuis la date affichée. La date civile suffit pour les données et le lien est un comportement de présentation.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 `Créé le` reste une date civile locale unique et stable au format `YYYY-MM-DD`. `Modifié le` contient une liste chronologique avec au plus une date par jour. Une modification le jour de la création peut apparaître dans les deux champs, qui gardent chacun leur sens.
- [x] #2 Plusieurs modifications le même jour, les écritures différées et les reprises après redémarrage ne dupliquent pas ce jour. Une modification après minuit ajoute le nouveau jour. Les clés et les formats YAML restent ceux des champs de date.
- [x] #3 Les anciennes entrées en double sont affichées une fois par jour et peuvent être normalisées par une reprise ciblée et réexécutable. Toutes les dates distinctes, le corps et les autres propriétés sont conservés. Une valeur illisible est signalée et préservée.
- [x] #4 Dans le panneau et les zones de note qui affichent ces champs, une date ouvre la note journalière correspondante dans le périmètre Flat Mind. La note est retrouvée par sa période journalière et sa date, même si son titre a changé. La dernière modification et les dates du détail sont toutes cliquables si leur note existe.
- [x] #5 Si aucune note ne correspond, la date reste lisible. Avec le module Journal actif, une action explicite peut ouvrir ou créer cette journée via le parcours habituel. L’affichage et l’enregistrement de l’historique ne créent pas de note automatiquement. Une date déjà liée reste ouvrable lorsque le module Journal est désactivé.
- [x] #6 Les tests vérifient les éditions répétées, minuit local, une reprise d’écriture, un historique existant en double, une note du jour renommée et une date sans note. Le README documente la nouvelle granularité et les liens. Les champs personnalisés date, datetime et time conservent leur comportement.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. appendHistory : au plus une date par jour, insérée à sa place chronologique ; pas d'écriture si le jour est déjà présent.
2. normalizeHistory et commande de reprise réexécutable avec confirmation ; valeurs illisibles conservées et signalées.
3. Affichage : jours distincts ; chaque date ouvre la note du jour retrouvée par sa période ; sans note, texte et bouton explicite si le Journal est actif.
4. Tests, guide, description du module.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Historique : appendHistory déduplique par dayOf, donc une ancienne valeur date-heure du même jour compte comme présente. Un jour différé plus ancien est inséré à sa place. Quand le jour est déjà dans le cache et que Créé le est renseigné, rien n'est écrit, ce qui économise des écritures sur mobile et avec Sync. Les reprises après redémarrage passent par le même chemin.
Reprise : commande timestamps-normalize, avec confirmation qui donne le nombre de fiches et les valeurs illisibles. Seule la clé Modifié le est réécrite. Une seconde exécution ne change rien.
Affichage : historyDays donne les jours distincts. Les dates sont des liens vers la note Période: Jour / Début (index par cellule), Journal actif ou non. Sans note, la date est en texte avec un bouton calendar-plus (Journal actif) qui appelle journal.open. L'affichage ne crée rien. Les valeurs illisibles sont affichées « (illisible) ».
Les anciens tests TASK-27 et TASK-37 qui attendaient une entrée par modification sont mis à jour.
Vérification : tests/history-days.test.ts 6/6 ; timestamps et timestamps-background verts ; les champs date, datetime et time ne sont pas touchés (tests existants verts).
Avant la normalisation dans le coffre réel : faire un essai sur une copie, selon la règle du coffre.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Modifié le garde au plus une date par jour, dans l'ordre chronologique, sans écriture quand le jour est déjà présent, y compris après une écriture différée ou un redémarrage. Les anciens doublons s'affichent une fois par jour ; une commande réexécutable les normalise en signalant et conservant les valeurs illisibles. Dans le panneau et les bandeaux, chaque date ouvre la note du jour retrouvée par sa période, même renommée et même Journal désactivé. Sans note, la date reste lisible, avec un bouton explicite d'ouverture ou de création si le Journal est actif.
<!-- SECTION:FINAL_SUMMARY:END -->
