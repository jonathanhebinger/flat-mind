---
id: TASK-2
title: Lire la hiérarchie Parents du coffre existant
status: Done
assignee:
  - '@claude'
created_date: '2026-12-05T10:57:00Z'
updated_date: '2026-12-05T11:46:00Z'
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
1. rawParents : Parents fait foi dès que la clé existe (même vide), sinon Parent ; Children et DerivedRelations ignorés.
2. Résolution des liens via metadataCache (alias [[cible|titre]] compris), repli sur Name/aliases pour un texte brut ; cible absente consignée sans interrompre.
3. Graphe en mémoire indexé par chemin de fichier (les notes id 0 sont distinguées par leur fichier) ; aucune écriture au chargement.
4. Tests : fixtures représentatives + chargement en mémoire du coffre réel.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Règles de reprise retenues : Parents fait foi dès que la clé existe (même null ou []) ; sinon l'ancien Parent est lu ; Children et DerivedRelations ne sont jamais lus. Nom est lu en repli d'affichage seulement. Aucune réécriture : la reprise se fait au fil de l'eau quand l'utilisateur ajoute un parent (les liens lus dans Parent sont alors recopiés dans Parents, Parent reste intact).
Une auto-référence (Home → Home) est ignorée. Un lien vers une cible absente est consigné (avertissement dans l'explorateur) sans bloquer la lecture.
Tests : tests/hierarchy.test.ts (fixture reprenant le coffre + chargement en mémoire du coffre réel, 0 écriture).
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Lecture du graphe de parenté (src/explorer/hierarchy.ts, parents.ts) : Parents prioritaire, Parent en repli, Parents vide respecté, alias de liens et texte brut résolus, cibles absentes signalées sans interruption, notes id 0 distinguées par chemin, aucune écriture au chargement. Vérifié par 8 tests dont un sur une copie en mémoire du coffre réel.
<!-- SECTION:FINAL_SUMMARY:END -->
