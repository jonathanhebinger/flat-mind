---
id: TASK-36
title: Reprendre après redémarrage un nettoyage de liens incomplet
status: Done
assignee:
  - '@claude'
created_date: '2026-12-09T15:32:00Z'
updated_date: '2026-12-09T15:57:00Z'
labels:
  - stabilisation
  - suppression
  - relations
dependencies: []
references:
  - TASK-29
  - TASK-30
  - src/core/references.ts
priority: high
type: bug
ordinal: 35000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Après la mise à la corbeille, un échec d'écriture peut laisser des parents ou relations orphelins. La relance repose aujourd'hui sur une liste en mémoire qui disparaît au redémarrage.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Après un échec simulé, redémarrer Obsidian ou recharger Flat Mind conserve les nettoyages en attente. La commande de relance indique les échecs restants et résout les cas redevenus accessibles.
- [x] #2 Relancer plusieurs fois préserve les nouveaux liens valides, une fiche restaurée, les autres valeurs et le corps Markdown. Les opérations déjà abouties sont écartées.
- [x] #3 Une reprise après changement de dossier n'écrit que dans le périmètre actif. Les échecs partiels et la suppression annulée restent testés.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Enregistrer la liste des nettoyages en attente dans data.json (pendingCleanups), à côté des réglages.
2. La relire au démarrage, avec un rappel ; persister à chaque changement.
3. Relance : écarter les opérations abouties ou sans fiche, ne pas écrire hors du périmètre actif, indiquer ce qui reste.
4. Tests : redémarrage simulé, nouveaux liens, fiche restaurée, échec répété, changement de dossier.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Stockage : data.json reçoit une clé pendingCleanups ; mergeSettings l'ignore, les réglages gardent donc leur format. Au chargement, seules les entrées bien formées sont reprises.
Relance stricte (déjà en place) : une valeur qui mène de nouveau à une note n'est pas retirée, ce qui préserve une fiche restaurée et les nouveaux liens.
Changements :
- une opération dont la fiche source n'existe plus est écartée (elle restait en attente indéfiniment) ;
- une source hors périmètre est laissée intacte et signalée.
Les tests existants de suppression annulée et d'échecs partiels (references.test.ts) restent verts.
Vérification : tests/cleanup-resume.test.ts 3/3 ; suite complète 151 réussis, 2 échecs Clipper préexistants.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Les nettoyages de liens en échec sont enregistrés dans data.json et survivent au redémarrage, avec un rappel au démarrage. La relance écarte les opérations abouties ou sans objet et préserve les nouveaux liens et les fiches restaurées. Elle n'écrit que dans le dossier Flat Mind actif et indique ce qui reste en attente.
<!-- SECTION:FINAL_SUMMARY:END -->
