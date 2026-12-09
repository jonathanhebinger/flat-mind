---
id: TASK-42
title: Rattacher le journal à son dossier et à sa note parente explicite
status: Done
assignee:
  - '@claude'
created_date: '2026-12-09T15:33:00Z'
updated_date: '2026-12-09T16:16:00Z'
labels:
  - stabilisation
  - journal
  - reglages
dependencies: []
references:
  - TASK-12
  - TASK-14
  - src/journal/module.ts
  - src/settings-tab.ts
priority: medium
type: bug
ordinal: 41000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Sur une copie du coffre, activer le Journal avec le réglage actuel crée le jour sous Flat Mind/Journal sans parent. Le dossier existant est Flat Mind/☀️ Journal. Le parent est actuellement choisi en comparant son titre au nom du dossier.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Le dossier relatif dans Flat Mind et la note parente s'affichent comme deux réglages distincts. Un parent choisi reste correct après renommage et en présence d'un homonyme.
- [x] #2 Avec le dossier existant ☀️ Journal et son parent configurés, ouvrir Aujourd'hui crée la fiche dans ce dossier avec le lien Parents attendu, puis la rouvre lors d'un second appel.
- [x] #3 Un coffre sans parent configuré peut utiliser le journal. Le guide explique comment sélectionner manuellement le dossier et le parent existants. L'activation ne déplace aucune note.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Réglage journal.parent {id, path}, résolu par id puis par chemin ; abandon du parent deviné d'après le nom du dossier.
2. Section Journal des réglages (src/journal/settings.ts) : dossier avec Choisir… et état existant ou absent ; note parente avec Choisir…, Retirer et suggestion d'un homonyme unique du dossier.
3. Tests : dossier ☀️ Journal et parent, renommage, homonymes, sans parent, note sans id, parent disparu ; guide.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Cause : journalParent() cherchait une note dont le titre égale le dernier segment du dossier. Avec le réglage « Journal », aucune ne correspondait (le dossier réel est ☀️ Journal), d'où un jour sans parent dans Flat Mind/Journal.
Le parent est maintenant explicite : journal.parent = {id, path}. Résolution par id (stable au renommage ; le chemin départage d'éventuels doublons), sinon par chemin pour une note sans id.
Réglages : la description du dossier dit s'il existe ou sera créé. Choisir… liste les dossiers du périmètre (getAllLoadedFiles). Un parent introuvable est signalé.
Aucune note n'est déplacée : les réglages ne touchent que les notes de période créées ensuite.
Pour le coffre réel : choisir ☀️ Journal comme dossier et la note ☀️ Journal comme parent dans les réglages.
Vérification : tests/journal-parent.test.ts 5/5 ; journal.test.ts configure maintenant le parent explicitement ; suite complète 170 réussis, 2 échecs Clipper préexistants.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Le journal a deux réglages distincts. Le dossier, relatif à Flat Mind, se choisit parmi les dossiers existants et sa description dit s'il existe. La note parente se choisit par le sélecteur ; elle est enregistrée par id, donc stable au renommage et sans confusion entre homonymes. Avec ☀️ Journal et son parent configurés, Aujourd'hui crée la fiche dans ce dossier avec Parents, puis la rouvre. Sans parent, le journal fonctionne ; rien n'est deviné ni déplacé.
<!-- SECTION:FINAL_SUMMARY:END -->
