---
id: TASK-28
title: Créer une note depuis le sélecteur de relation
status: Done
assignee:
  - '@claude'
created_date: '2026-12-06T11:39:00Z'
updated_date: '2026-12-06T11:53:00Z'
labels:
  - relations
  - creation
  - presentation
milestone: m-1
dependencies:
  - TASK-7
  - TASK-8
references:
  - src/ui/suggest.ts
  - src/presentation/cells.ts
  - src/types/ui.ts
documentation:
  - README.md
priority: medium
type: feature
ordinal: 27000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Lorsqu'une cible manque pendant la saisie d'une relation, l'utilisateur doit pouvoir la créer depuis sa recherche et rester dans le même parcours. Par exemple, la recherche d'un auteur depuis une Citation peut ouvrir la création d'une Personne avec le nom déjà saisi.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Le sélecteur de relation propose `Créer « texte saisi »…` pour une recherche non vide, y compris si aucun résultat n'existe. Cette action est distincte des résultats existants et utilisable au clavier.
- [x] #2 Valider cette option ouvre la modale habituelle de création avec le titre de la recherche et le type cible de la relation préremplis. L'utilisateur peut ajuster le titre et sélectionner un type compatible lorsque plusieurs conviennent.
- [x] #3 À la validation de la modale de création, la fiche est créée via le parcours habituel et ajoutée à la relation d'origine. La cardinalité, les liens existants et l'inverse éventuel suivent les mêmes règles que lorsqu'on choisit une fiche existante.
- [x] #4 Annuler la création laisse la relation intacte. Si la création échoue, elle ne produit aucun lien vide. Vérifier le parcours depuis le panneau et les autres surfaces qui éditent une relation avec le même sélecteur, dont l'en-tête ou le pied de note lorsqu'ils proposent ce contrôle.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. ui/suggest : NoteOrCreateSuggestModal ajoute « Créer « texte » … » en dernière suggestion dès que la recherche n'est pas vide ; chooseOrCreateNote renvoie la note ou le texte à créer.
2. CreateNoteModal : options types autorisés (type cible et sous-types, présélection du type cible), ouverture de la fiche facultative, rappel onCreated.
3. PropertyCells.relation (panneau, en-tête, pied) : créer puis addTarget ; annulation ou échec sans lien.
4. Tests : clavier/suggestions, préremplissage, lien et inverse, cardinalité simple, annulation, échec.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Tests (tests/relation-create.test.ts, 5) : entrée de création en dernier pour une recherche non vide, absente pour une recherche vide, présente sans résultat ; modale préremplie (titre, type cible, menu limité au type cible et à son sous-type) ; fiche créée d'un sous-type, ajoutée à la relation, inverse écrit, fiche d'origine restée active ; relation à cible unique remplacée ; annulation et échec d'écriture sans lien ; parcours depuis le pied de note.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Le sélecteur de relation (NoteOrCreateSuggestModal) ajoute « Créer « texte » … » après les résultats dès que la recherche n'est pas vide. L'entrée se choisit au clavier comme les autres, et des instructions l'indiquent. La choisir ouvre CreateNoteModal avec le titre saisi et le type cible présélectionné ; le menu se limite au type cible et à ses sous-types (nouvelles options allowedTypes, open et onCreated). Après la création réussie, la fiche est ajoutée par RelationSync.addTarget, qui applique la cardinalité et l'inverse comme pour une cible existante. On reste sur la fiche d'origine. Annuler ou échouer n'écrit aucun lien. PropertyCells portant le contrôle, le panneau, l'en-tête et le pied ont le même parcours. Vérifié par 5 tests ; pas vu dans Obsidian.
<!-- SECTION:FINAL_SUMMARY:END -->
