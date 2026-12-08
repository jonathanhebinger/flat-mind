---
id: TASK-30
title: Vérifier les parents et dépendances avant la suppression d'une note
status: Done
assignee:
  - '@claude'
created_date: '2026-12-06T11:58:00Z'
updated_date: '2026-12-08T14:50:00Z'
labels:
  - relations
  - explorateur
milestone: m-1
dependencies:
  - TASK-29
references:
  - src/core/references.ts
  - src/types/model.ts
  - src/settings.ts
documentation:
  - README.md
priority: high
type: enhancement
ordinal: 29000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
TASK-29 présente les liens de relations et de Parents que Flat Mind retire après suppression. Élargir la confirmation pour montrer l'effet concret sur l'arborescence et repérer les autres usages d'une note, en particulier quand elle sert de type ou de template.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 L'alerte présente les parents sous lesquels la note disparaîtra et les enfants qui la référencent. Elle indique quels enfants perdront leur dernier parent et lesquels conserveront leurs autres parents.
- [x] #2 Si la note sert de type, l'alerte identifie les fiches qui la référencent dans `Type`, les types qui en héritent via `Extends` et les définitions de relation qui la ciblent via `Target`.
- [x] #3 L'alerte identifie les usages comme `Template` de fiche ou de période de journal, les règles de dossier et le type de capture Web Clipper. Les usages sont résolus par chemin pour distinguer les fichiers homonymes.
- [x] #4 Les wikiliens et transclusions du corps des notes concernés sont signalés dans un groupe séparé. Le dialogue indique clairement quels liens de `Parents` et de relation seront nettoyés, et quelles références structurelles ou Markdown seront seulement signalées.
- [x] #5 Vérifier la confirmation sur une note sans référence, un parent unique, un parent parmi plusieurs, un type utilisé et un template partagé. Annuler préserve la note et ses usages.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Construire un inventaire pur deletionImpact (src/core/deletion.ts) à partir de l'index des références.
2. Remplacer la confirmation en texte par une fenêtre à quatre groupes : arborescence, liens retirés, références signalées, liens du corps.
3. Résoudre templates et réglages par chemin (NoteService.resolveSetting partagé avec le journal).
4. Tester les cinq scénarios de l'AC5 ; README et styles.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Index de TASK-29 réutilisé : les enfants sont les fiches qui citent la note dans Parents ; leurs autres parents sont résolus depuis leur frontmatter, sans dépendre du module Explorateur.
Une note n'est jamais sa propre source : un type dont une relation se cible lui-même ne se signale pas.
Web Clipper : seul le réglage clipper.typePath explicite est signalé (lu sans importer le module du clipper, encore en cours dans l'autre session). Le type par défaut utilisé quand ce réglage est vide n'est pas signalé.
Fake Obsidian : getFileCache expose links et embeds du corps.
Vérification : tests/references.test.ts 12/12 ; suite complète 129 réussis, 2 échecs préexistants dans tests/clipper.test.ts (autre session).
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
La confirmation de suppression affiche quatre groupes distincts.
- Arborescence : parents quittés ; enfants qui perdent leur dernier parent et passent à la racine ; enfants qui restent sous d'autres parents.
- Liens retirés automatiquement : Parents et relations.
- Références signalées et non modifiées : fiches (Type), sous-types (Extends), relations (Target), Template de type, templates du journal, règles de dossier, type des captures web.
- Liens et transclusions du corps.
Toutes les valeurs sont résolues par chemin, ce qui écarte les homonymes. Les tests couvrent : aucune référence, un seul parent, un parent parmi plusieurs, type utilisé, template partagé, Annuler.
<!-- SECTION:FINAL_SUMMARY:END -->
