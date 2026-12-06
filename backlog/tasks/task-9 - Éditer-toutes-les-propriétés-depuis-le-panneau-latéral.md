---
id: TASK-9
title: Éditer toutes les propriétés depuis le panneau latéral
status: Done
assignee:
  - '@claude'
created_date: '2026-12-05T10:57:00Z'
updated_date: '2026-12-06T11:25:00Z'
labels:
  - presentation
milestone: m-1
dependencies:
  - TASK-5
  - TASK-6
  - TASK-8
documentation:
  - README.md
priority: medium
type: feature
ordinal: 9000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Le panneau latéral est la surface de saisie complète, y compris pour les propriétés qui restent masquées dans l'en-tête.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Le panneau suit la note active et présente les propriétés de base, celles du type, les relations et les propriétés déjà stockées dans la fiche.
- [x] #2 Chaque valeur éditable se modifie directement dans sa ligne avec le contrôle du type, y compris les choix multiples et les relations. Les menus et calendriers peuvent s'ancrer au champ.
- [x] #3 Une propriété masquée dans l'en-tête reste accessible dans le panneau. Une fiche incomplète peut être saisie et enregistrée.
- [x] #4 Une saisie invalide affiche une erreur dans la ligne en conservant la valeur enregistrée. Une saisie valide préserve le reste du frontmatter.
- [x] #5 Le panneau d'édition affiche les champs en lignes de liste. Un clic sur la valeur passe la ligne en édition sur place, avec un contrôle adapté et un moyen d'annuler la saisie.
- [x] #6 Le glisser-déposer change l'ordre des champs du type dans le panneau. Le nouvel ordre est enregistré sur le type et se retrouve après réouverture ainsi que sur une autre fiche du même type. Les valeurs du frontmatter sont conservées.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. inline-edit.ts : éditeur par type de champ (texte, nombre, date, heure, booléen, choix simple et multiple, listes), lecture validée par readValue.
2. Panneau : lignes en lecture, clic sur la valeur → édition sur place, Enter/✓ enregistre, Échap/Annuler restaure ; erreur dans la ligne sans écrire.
3. Glisser-déposer des lignes du type → TypesModule.moveField réordonne Fields sur le type propriétaire.
4. Tests DOM : édition, erreur, annulation, ordre persistant sur une autre fiche.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Tests DOM (tests/panel.test.ts, 6) : lignes en lecture, clic → éditeur, Annuler/Échap, erreurs nombre et URL sans écriture (fichier identique), valeur valide n'écrivant que sa clé, choix simple et multiple, champ vidé à null, propriété hors type, glisser-déposer haut/bas sur Fields, ordre retrouvé après réouverture et sur un sous-type, dépôt refusé entre types propriétaires différents. Les anciens contrôles à validation au blur (controls.ts) sont retirés.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Le panneau latéral affiche chaque propriété en ligne de liste. Un clic sur la valeur ouvre un éditeur adapté au champ (src/presentation/inline-edit.ts) avec ✓/Entrée et ✕/Échap. La saisie est relue par readValue : une valeur refusée s'affiche en erreur dans la ligne et rien n'est écrit (un texte non numérique n'est plus enregistré dans un champ nombre). Les propriétés hors type et Name utilisent le même mode. Une poignée permet de glisser une ligne du type ; TypesModule.moveField réordonne alors Fields sur le type propriétaire en gardant chaque entrée intacte. Les relations gardent leurs étiquettes d'ajout et de retrait dans la ligne. Vérifié par 6 tests DOM ; suite complète au vert hors 2 tests clipper de l'autre session. Pas de vérification dans Obsidian même.
<!-- SECTION:FINAL_SUMMARY:END -->
