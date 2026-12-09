---
id: TASK-48
title: Publier la première release Flat Mind installable sur ordinateur et mobile
status: In Progress
assignee:
  - '@claude'
created_date: '2026-12-09T15:33:00Z'
updated_date: '2026-12-09T16:36:00Z'
labels:
  - stabilisation
  - release
  - distribution
  - mobile
dependencies:
  - TASK-32
  - TASK-33
  - TASK-34
  - TASK-35
  - TASK-36
  - TASK-37
  - TASK-42
  - TASK-44
  - TASK-45
  - TASK-46
  - TASK-31
references:
  - manifest.json
  - versions.json
  - README.md
  - https://github.com/jonathanhebinger/flat-mind/releases
priority: high
type: task
ordinal: 47000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
GitHub ne propose actuellement aucune release. La distribution doit fournir l'artefact réellement validé et une procédure de mise à jour utilisable pour le même coffre sur ordinateur et téléphone.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Le tag, le manifeste et les trois artefacts publiés proviennent de la révision qui a passé la recette. Refaire l'installation à partir des fichiers publiés sur un coffre de test.
- [ ] #2 Les notes de version et le README indiquent le périmètre livré, les versions compatibles, l'installation, la mise à jour et les résultats effectivement vérifiés sur Android et iOS.
- [ ] #3 La procédure de mise à jour conserve les réglages et les notes gérées. Le statut d'une éventuelle distribution via catalogue ou chargeur de plugins est décrit selon les canaux effectivement disponibles.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Préparé sans publication : notes de version docs/releases/0.1.0.md, en brouillon avec « À COMPLÉTER » pour les résultats sur appareil.
2. scripts/release.mjs : contrôle du build de recette (empreintes, manifeste de la révision, versions.json, tag, notes), assemblage dans release/publish-<version>/ et commandes à lancer à la main.
3. Guide « Publier une release ».
4. Après la recette (TASK-31, 37, 47) et la décision sur TASK-44 et 45 : compléter les notes, relancer le script sans --draft.
5. Sur accord explicite : tag, envoi, release GitHub ; réinstallation depuis les fichiers publiés.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Préparation locale, rien de publié : aucun tag, aucun envoi, aucune release.
- Notes de version : docs/releases/0.1.0.md (périmètre, compatibilité, installation, mise à jour conservant data.json et les notes, canaux). Les résultats Android, iOS et ordinateur, la révision, les limites Web Clipper et l'essai BRAT restent « À COMPLÉTER ». Le catalogue communautaire est indiqué comme non soumis.
- scripts/release.mjs vérifié sur le build 322052199d39 : sans --draft, il refuse (7 lignes à compléter) ; avec --draft, il assemble release/publish-0.1.0-brouillon et affiche git tag, git push et les étapes de la release GitHub. tests/release.test.ts 3/3 (empreinte modifiée, manifeste différent, tag posé ailleurs, notes absentes ou incomplètes).
Points à trancher avant publication : la version (0.1.0 existe déjà sans identité dans le coffre ; garder 0.1.0 ou passer à 0.2.0) ; TASK-44 et 45 livrés ou exclus ; dépôt public ou non (BRAT, téléchargements). gh n'est pas installé sur ce poste : release à créer dans l'interface GitHub ou après installation de gh.
<!-- SECTION:NOTES:END -->
