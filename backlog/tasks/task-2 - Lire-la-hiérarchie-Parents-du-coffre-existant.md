---
id: TASK-2
title: Lire la hiérarchie Parents du coffre existant
status: Done
assignee:
  - '@claude'
created_date: '2026-12-05T10:57:00Z'
updated_date: '2026-12-05T11:57:00Z'
labels:
  - explorateur
milestone: m-0
dependencies:
  - TASK-1
  - TASK-16
documentation:
  - README.md
priority: high
type: feature
ordinal: 2000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
L'explorateur lit `Parents` selon la convention cible. Le contenu de l'ancien coffre sert à vérifier les cas représentatifs et alimente le ticket de reprise lorsque les données diffèrent.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Une note avec plusieurs liens dans `Parents` est rattachée à chaque note cible, y compris si le lien comporte un alias.
- [x] #2 Un champ `Parents` absent ou vide représente une note sans parent.
- [x] #3 Une cible absente est gérée sans interrompre la lecture. `Parents` est la seule source des liens de parenté.
- [x] #4 L'index distingue les fichiers par leurs liens résolus et le chargement ne réécrit aucun fichier.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. rawParents : Parents est la seule source ; absent, null ou [] = sans parent. Parent, Children, DerivedRelations, HiddenInTree et ShowAtRoot ne sont pas lus.
2. Résolution des liens comme Obsidian (getFirstLinkpathDest), alias [[cible|titre]] compris ; cible absente consignée sans interrompre.
3. Graphe en mémoire indexé par chemin de fichier résolu ; aucune écriture au chargement.
4. Tests : fixture reprenant le coffre + chargement en mémoire du coffre réel.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Convention retenue par l'utilisateur : tout passe par Parents. Les replis initiaux sur Parent et Nom, la recherche d'un texte brut par Name/alias, et les drapeaux HiddenInTree/ShowAtRoot ont été retirés du code ; la reprise des anciennes notes relève de TASK-17.
Une auto-référence est ignorée. Une cible absente est consignée (avertissement « Parent introuvable » dans l'explorateur).
Tests : tests/hierarchy.test.ts (7 tests, dont le coffre réel en mémoire, 0 écriture).
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Lecture du graphe de parenté (src/explorer/hierarchy.ts, parents.ts) depuis Parents seul : liens avec alias résolus, Parents absent ou vide = sans parent, cibles absentes signalées sans interruption, fichiers distingués par leur lien résolu (id 0 partagé), aucune écriture au chargement. Vérifié par 7 tests dont un sur une copie en mémoire du coffre réel.
<!-- SECTION:FINAL_SUMMARY:END -->
