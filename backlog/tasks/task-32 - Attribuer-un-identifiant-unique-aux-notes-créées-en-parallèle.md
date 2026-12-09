---
id: TASK-32
title: Attribuer un identifiant unique aux notes créées en parallèle
status: Done
assignee:
  - '@claude'
created_date: '2026-12-09T15:32:00Z'
updated_date: '2026-12-09T15:37:00Z'
labels:
  - stabilisation
  - identite
  - creation
dependencies: []
references:
  - src/core/notes.ts
  - src/types/creation.ts
  - src/journal/module.ts
  - src/identity/module.ts
priority: high
type: bug
ordinal: 31000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Deux créations lancées ensemble avec un template ont produit deux noms distincts portant le même id et le même suffixe. Les créations de fiches, du journal et l'attribution d'une identité au renommage partagent une convention d'identifiants.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Deux créations concurrentes avec templates produisent deux identifiants distincts, repris dans leurs suffixes. Le cas mixte fiche et note de journal est couvert.
- [x] #2 Attribuer un id lors du renommage utilise les mêmes garanties. Une note existante conserve son id et la valeur 0 reste réservée aux fichiers système.
- [x] #3 Un échec de création suivi d'une relance laisse les fichiers déjà créés cohérents. Des tests reproduisent l'entrelacement de deux opérations.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Reproduire : deux créations avec template lisent le même maximum avant que l'une soit écrite.
2. NoteService.nextId : marque haute des id attribués pendant la session, réservée de façon synchrone avant toute attente.
3. Renommage : garder l'id existant (frontmatter, sinon suffixe du nom de fichier), 0 compris.
4. Tests d'entrelacement : fiche + fiche, fiche + journal, renommage concurrent, échec puis relance.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Cause : nextId() relisait le coffre ; entre l'attribution et vault.create, la lecture du template rendait la main, et une deuxième création trouvait le même maximum.
Correctif : NoteService garde lastIssued. Un id attribué n'est jamais redonné pendant la session, même après un échec : on accepte des trous dans la numérotation.
Renommage (identity.applyName) : NoteService.existingId réutilise l'id du frontmatter, sinon le suffixe base 36 du nom de fichier, qu'il écrit alors dans id. Avant, une note « Titre · 5G » sans id recevait un nouvel id et changeait de suffixe.
Hors périmètre : deux appareils qui créent hors ligne en même temps peuvent encore attribuer le même id (aucune coordination entre appareils).
Vérification : tests/ids.test.ts 4/4. Sur l'ancien code, 3 de ces tests échouent ; le test échec puis relance passe sur les deux versions et vérifie la cohérence. Suite complète : 137 réussis, 2 échecs préexistants du Clipper (autre session).
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Les identifiants sont réservés de façon synchrone avec une marque haute de session. Deux créations simultanées (fiches avec template, fiche et journal, renommage) reçoivent des id distincts, repris dans leurs suffixes. Au renommage, une note garde son id (frontmatter ou suffixe existant), 0 compris. Tests d'entrelacement ajoutés. Limite : pas de coordination entre deux appareils hors ligne.
<!-- SECTION:FINAL_SUMMARY:END -->
