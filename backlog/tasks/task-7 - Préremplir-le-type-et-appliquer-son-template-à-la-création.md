---
id: TASK-7
title: Préremplir le type et appliquer son template à la création
status: Done
assignee:
  - '@claude'
created_date: '2026-12-05T10:57:00Z'
updated_date: '2026-12-06T11:05:00Z'
labels:
  - types
  - templates
milestone: m-1
dependencies:
  - TASK-6
documentation:
  - README.md
priority: medium
type: feature
ordinal: 7000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Créer une fiche depuis un dossier ou depuis un parent doit proposer le type qui correspond au contexte de saisie.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Une règle de dossier ou de parent permet de préremplir `Type` à la création. L'utilisateur peut choisir un autre type avant de créer la note.
- [x] #2 Le type enregistré reste stable si la note est déplacée ou si ses parents changent.
- [x] #3 Un template peut être lié à chaque type et sert à la création d'une nouvelle note de ce type.
- [x] #4 La priorité entre règle de dossier et règle de parent, y compris avec plusieurs parents, est décidée et vérifiable sur un cas de conflit.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Vérifier la création existante (src/types/creation.ts, CreateNoteModal) contre les critères.
2. Ajouter l'entrée « créer depuis un dossier » : menu de dossier de l'explorateur de fichiers et des lignes de dossier de l'explorateur Flat Mind, qui passe ce dossier à la fenêtre de création.
3. Tests : priorité parent/dossier avec conflit à plusieurs parents, type choisi conservé au déplacement et au changement de parents, template direct, absent ou d'un autre type, menus de dossier.
4. Décision documentée dans le README.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Écart trouvé : les règles de dossier ne s'appliquaient qu'au dossier des nouvelles fiches des réglages, aucune création ne partait d'un dossier. Ajouts : menu « Nouvelle fiche Flat Mind ici… » sur les dossiers du périmètre dans l'explorateur de fichiers (événement file-menu), menu « Nouvelle fiche dans ce dossier… » sur les lignes de dossier de l'explorateur Flat Mind ; openCreateModal accepte un dossier relatif. NoteService.folderInScope et relativePath gèrent le dossier racine lui-même. Le faux runtime trouve désormais un dossier impliqué par ses fichiers.
tests/creation.test.ts (4 cas) : règle de dossier la plus précise, parent type prioritaire, conflit Divers/Personnes/Idées résolu par l'ordre de Parents ; type choisi à la place de la suggestion enregistré et stable après déplacement et changement de Parents ; template du type appliqué (corps, {{title}}, {{date}}, valeurs par défaut) ; menus de dossier, rien hors du périmètre.
Non testé automatiquement : la liste déroulante de la fenêtre CreateNoteModal (Modal factice dans les tests) ; le choix manuel y remplace la suggestion via typeTouched.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
La création d'une fiche propose le type du contexte : le premier parent qui est une note de type, sinon la règle de dossier la plus précise. Le type reste modifiable dans la fenêtre, qui affiche la raison de la proposition. Le Template du type remplit le corps et les valeurs par défaut. Une fois écrit, Type ne bouge plus ni au déplacement ni au changement de parents.
Ajout : créer depuis un dossier, par le menu des dossiers dans l'explorateur de fichiers et dans l'explorateur Flat Mind.
Vérifié par tests/creation.test.ts (4 cas). La fenêtre elle-même n'est pas couverte par les tests.
<!-- SECTION:FINAL_SUMMARY:END -->
