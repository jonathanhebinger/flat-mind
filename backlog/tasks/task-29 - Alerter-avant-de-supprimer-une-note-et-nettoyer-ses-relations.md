---
id: TASK-29
title: Alerter avant de supprimer une note et nettoyer ses relations
status: Done
assignee:
  - '@claude'
created_date: '2026-12-06T11:43:00Z'
updated_date: '2026-12-06T11:56:00Z'
labels:
  - relations
  - explorateur
milestone: m-1
dependencies:
  - TASK-8
references:
  - src/types/relation-sync.ts
  - src/explorer/view.ts
documentation:
  - README.md
priority: high
type: feature
ordinal: 28000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Quand une note est supprimée, Flat Mind connaît l'événement mais retire actuellement seulement son propre état de synchronisation. Les fiches qui pointaient vers elle peuvent garder des liens morts. L'utilisateur veut voir ce qui sera affecté avant de confirmer la suppression.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 L'action de suppression de note dans Flat Mind affiche avant la mise à la corbeille le nom de la note et les fiches et champs où un lien sera retiré. Annuler laisse la note et ses liens intacts.
- [x] #2 Après une suppression réussie, les notes restantes du périmètre perdent uniquement les liens qui ciblaient la note supprimée dans leurs champs de relation et dans `Parents`. Les relations directes, inverses et symétriques sont couvertes, ainsi que les liens avec alias et les notes homonymes.
- [x] #3 Les autres cibles d'un champ, les autres propriétés et le corps Markdown sont conservés. Une note avec plusieurs parents garde ses autres parents. L'explorateur et le panneau se mettent à jour.
- [x] #4 Le nettoyage s'applique aussi lorsqu'une suppression faite depuis l'explorateur natif est détectée. Flat Mind présente l'alerte détaillée avant suppression lorsque l'action est déclenchée depuis sa commande.
- [x] #5 Une suppression annulée ou échouée ne retire aucun lien. Si une écriture du nettoyage échoue après suppression, les notes concernées sont signalées et relancer le nettoyage n'affecte que les références restantes à la note supprimée.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. core/references.ts : index des liens de Parents et des champs relation des fiches du périmètre, résolus tant que la cible existe (alias et homonymes compris) ; tenu à jour sur changed/create/rename/resolved et au démarrage ou à l'arrêt d'un module.
2. Événement delete (Flat Mind ou explorateur natif, fichier ou dossier) : retirer de chaque source exactement les valeurs qui visaient la note supprimée ; autres cibles, propriétés et corps conservés.
3. Commande « Supprimer la note active… » et menu de l'explorateur Flat Mind : confirmation listant la note, les fiches et champs touchés ; trashFile seulement après confirmation.
4. Échec d'écriture : notes signalées, commande « Relancer le nettoyage… » ne retirant que les valeurs qui ne mènent toujours à aucune note.
5. Tests et README.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Tests (tests/references.test.ts, 6) : confirmation nommant la note, les fiches et les champs, Annuler sans effet ; suppression confirmée qui retire Mao de Parents et Auteurs mais garde Ray, Racine, la propriété non relation et le corps ; suppression native nettoyée pour une relation symétrique et pour des homonymes de dossiers différents ; corbeille en échec sans retrait ; écriture en échec signalée puis relance qui retire seulement les liens restés orphelins (Ray) et garde ceux d'une note recréée au même chemin (Mao) ; entrée de menu de l'explorateur. Le faux FileManager gagne trashFile.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Nouveau ReferenceService (src/core/references.ts), chargé par le plugin. Il indexe les liens de Parents et des champs relation des fiches du périmètre, résolus tant que la cible existe. L'index est tenu à jour note par note (changed), reconstruit sur create, rename, un changement de type et au démarrage ou à l'arrêt d'un module. À chaque suppression (événement delete, depuis Flat Mind ou l'explorateur natif, fichier ou dossier), les valeurs exactes qui visaient la note sont retirées des sources ; les autres cibles, propriétés et le corps sont conservés, et l'inverse ne produit pas d'écriture parasite. La commande « Supprimer la note active… » et l'entrée de menu de l'explorateur Flat Mind confirment d'abord, en listant les fiches et champs touchés, puis appellent trashFile. Une écriture en échec est signalée et gardée en attente ; « Relancer le nettoyage… » ne retire que les valeurs encore orphelines. Vérifié par 6 tests ; pas vu dans Obsidian.
<!-- SECTION:FINAL_SUMMARY:END -->
