---
id: TASK-25
title: Reprendre les définitions de champs et relations des types historiques
status: Done
assignee:
  - '@claude'
created_date: '2026-12-06T10:48:00Z'
updated_date: '2026-12-06T11:00:00Z'
labels:
  - types
  - relations
  - reprise
milestone: m-1
dependencies:
  - TASK-6
references:
  - src/types/model.ts
documentation:
  - README.md
priority: high
type: task
ordinal: 24000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
La fiche Idée de la capture signale Statut sans choix. La note `Idées · S` contient pourtant quatre choix sous `Options.Values`, alors que le modèle actuel lit `Values`. Les notes `Citations`, `Sources`, `Personnes`, `Concepts` et `Idées` donnent aussi les exemples réels des anciennes définitions `Relations`.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Une reprise ponctuelle des notes de type reporte les valeurs et réglages depuis leur ancienne structure vers la convention cible. Sur une fiche Idée, Statut propose À creuser, En cours, Traitée et Abandonnée sans avertissement.
- [x] #2 Les anciennes relations sont reportées dans les champs `relation` du type avec la même clé de valeur, le type cible, la cardinalité et l'inverse éventuel. Le champ Source déjà rempli dans une fiche Idée reste renseigné.
- [x] #3 Vérifier sur les modèles existants les cas suivants. Citation vers Sources sans inverse, Sources et Personnes avec inverse, Idées liées symétriques. Les valeurs explicites et références déjà présentes restent résolues.
- [x] #4 L'ordre historique utile est repris dans l'ordre des champs. Les anciennes données de disposition restent disponibles pour la reprise du layout dans TASK-10. Le ménage est vérifié sur une copie avant intervention sur le coffre.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Script ponctuel scripts/migrate-legacy-types.mjs (hors plugin, pas de code de compatibilité) : à blanc par défaut, --write pour écrire ; frontmatter modifié via l'API Document de yaml pour laisser les autres clés intactes.
2. Fields : id et Options retirés, Values/Multiple/Multiline/URL remontés au premier niveau.
3. Relations : directed → champ relation sans inverse ; bidirectional → champ sur chaque type avec Inverse croisé (côté droit écrit sur le type cible) ; symmetric → champ qui est son propre inverse. Même clé de valeur, Target, Multiple selon Cardinality.
4. Ordre des champs d'après FieldOrder ; Relations et FieldOrder retirés ; Layout conservé, ses jetons d'anciens identifiants traduits en clés pour TASK-10.
5. Tests sur fixture et sur le coffre réel chargé en mémoire ; exécution sur une copie du coffre, vérification, puis sur le coffre avec sauvegarde.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Script ponctuel scripts/migrate-legacy-types.mjs (hors plugin). Il modifie le frontmatter avec l'API Document de yaml : seules Fields, Relations, FieldOrder et les jetons de Layout changent, le reste et le corps restent identiques au caractère près.
Contrôle des fiches : 10 valeurs de relation étaient écrites en nom simple (Mao, Influence…), que l'ancien plugin résolvait par le nom ; 7 inverses n'existaient que par cette résolution. Pour que les valeurs restent résolues, la reprise les convertit en lien quand une seule note du type cible porte ce nom (Name, alias ou titre). 9 converties ; reste « Dr K » sur HealthyGamerGG · 3W, qu'aucune note ne porte. Après reprise : 0 inverse absent.
Vérification : tests/migrate-legacy-types.test.ts 4/4 (fixture et coffre réel repris en mémoire). Copie du coffre reprise avec --write : diff limité aux 17 notes attendues, suite complète relancée sur la copie (seul écart, le test de périmètre qui attend AGENTS.md hors de la copie), reprise rejouée sans changement. Puis coffre repris : identique à la copie vérifiée. Suite complète 57/59, les 2 échecs étant les tests Web Clipper non commités d'une autre session.
Sauvegarde des notes d'origine : scratchpad vault-backup-t25 (temporaire) ; l'historique d'Obsidian Sync garde aussi les versions précédentes.

2026-12-06, à la demande de l'utilisateur : « Dr K » sur HealthyGamerGG · 3W relié à Alok Kanojia · 4Q, avec l'inverse ajouté dans personnes_oeuvres. Le rapport du script donne désormais 0 valeur non résolue et 0 inverse absent.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Reprise ponctuelle des types historiques vers la convention Fields, par scripts/migrate-legacy-types.mjs (à blanc par défaut, --write pour écrire, rejouable).
- Les réglages sous Options passent au premier niveau du champ : Statut propose ses quatre choix sans avertissement.
- Chaque extrémité de Relations devient un champ relation du type qui la porte : même clé de valeur, Target, Multiple selon la cardinalité, Inverse croisé ; une relation symétrique est son propre inverse. Citation → Sources sans inverse, Sources ⇄ Personnes, Idées liées symétriques.
- L'ordre des champs suit FieldOrder. Layout est conservé, avec des jetons traduits en clés pour TASK-10.
- 9 valeurs de relation écrites en nom simple sont converties en liens, pour rester résolues.
Vérifié par 4 tests (fixture et coffre réel), puis sur une copie du coffre, puis appliqué au coffre (17 notes).
Reste : « Dr K » sur HealthyGamerGG, à relier à la main ; le ménage des autres clés anciennes relève de TASK-17, la disposition de TASK-10.
<!-- SECTION:FINAL_SUMMARY:END -->
