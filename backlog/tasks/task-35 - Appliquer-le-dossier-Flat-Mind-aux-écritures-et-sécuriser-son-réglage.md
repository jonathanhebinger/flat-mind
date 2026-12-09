---
id: TASK-35
title: Appliquer le dossier Flat Mind aux écritures et sécuriser son réglage
status: Done
assignee:
  - '@claude'
created_date: '2026-12-09T15:32:00Z'
updated_date: '2026-12-09T15:55:00Z'
labels:
  - stabilisation
  - perimetre
  - reglages
dependencies: []
references:
  - TASK-22
  - src/identity/module.ts
  - src/core/notes.ts
  - src/settings-tab.ts
priority: high
type: bug
ordinal: 34000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Le renommage d'une fiche a réécrit le libellé d'un lien frontmatter dans un fichier extérieur à Flat Mind. Effacer temporairement le dossier racine dans les réglages étend aussi la portée de lecture à tout le coffre.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Flat Mind limite ses lectures et réécritures automatiques au dossier validé. Lors du renommage, ses mises à jour de libellé s'appliquent aux liens internes. La maintenance native du chemin des liens par Obsidian reste possible.
- [x] #2 Saisir, vider ou annuler un chemin dans les réglages garde le dernier périmètre validé. Seule la validation d'un dossier valide active le nouveau périmètre.
- [x] #3 Un test distingue les mises à jour natives d'Obsidian des écritures de Flat Mind. Changer le réglage ne déplace aucun fichier. Le déplacement des notes existantes reste manuel.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Recenser les écritures automatiques et leur garde de périmètre.
2. Renommage : libellés des liens de frontmatter réécrits seulement dans le périmètre.
3. Réglage : brouillon + Valider (dossier existant) / Annuler ; plus de relance à la frappe.
4. Tests : mises à jour natives et écritures Flat Mind distinguées ; aucun fichier déplacé.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Audit des écritures automatiques :
- identity (libellés des liens) : seul site hors périmètre ; il est désormais filtré par inScope.
- references, relation-sync, timestamps, journal, création : déjà limités au périmètre (index, résolution ou garde inScope).
- Le panneau n'édite pas une note hors périmètre.
Réglage : src/root-folder.ts (checkRootFolder et renderRootFolderSetting). Le debounce restartSoon, qui relançait les modules à la frappe, est retiré.
Commit : settings-tab.ts indexé depuis HEAD avec ce seul changement ; les modifications du Clipper (autre session) restent hors commit.
Vérification : tests/root-scope.test.ts 2/2 ; suite complète 148 réussis, 2 échecs Clipper préexistants.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Flat Mind ne réécrit plus le libellé des liens hors de son dossier : Obsidian continue de suivre les chemins partout. Le réglage du dossier passe par Valider (dossier existant seulement) et Annuler. Saisir ou vider le champ garde le dernier périmètre validé, et aucun fichier n'est déplacé.
<!-- SECTION:FINAL_SUMMARY:END -->
