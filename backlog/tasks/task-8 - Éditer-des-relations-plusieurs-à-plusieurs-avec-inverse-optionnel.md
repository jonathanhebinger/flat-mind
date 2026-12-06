---
id: TASK-8
title: Éditer des relations plusieurs-à-plusieurs avec inverse optionnel
status: Done
assignee:
  - '@claude'
created_date: '2026-12-05T10:57:00Z'
updated_date: '2026-12-06T11:15:00Z'
labels:
  - relations
milestone: m-1
dependencies:
  - TASK-6
documentation:
  - README.md
priority: medium
type: feature
ordinal: 8000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Une citation doit pouvoir désigner plusieurs personnes et plusieurs sources. Les liens métier doivent être compréhensibles depuis le frontmatter de chaque fiche.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Une relation déclarée avec un type cible accepte plusieurs notes compatibles, et une cible peut être liée depuis plusieurs fiches.
- [x] #2 Si l'inverse est activé, chaque ajout ou retrait met à jour le champ inverse écrit dans le frontmatter des notes concernées.
- [x] #3 Avec l'inverse désactivé, aucune propriété inverse n'est écrite sur les cibles.
- [x] #4 Une répétition ne duplique pas un lien. Une cible absente ou un échec d'écriture est signalé et l'opération reste récupérable.
- [x] #5 Dans la définition d'un type, une liste Relations indique pour chaque entrée le libellé, le type cible, la cardinalité et le champ inverse éventuel. La liste est vérifiée avec les relations directes, inverses et symétriques des types existants.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Vérifier RelationSync (ajout, retrait, inverse, réparation) contre les critères.
2. Panneau : dans la définition d'un type, séparer Champs et Relations ; chaque relation affiche libellé, type cible, cardinalité et inverse (ou symétrique, ou sans inverse).
3. Rendre réels les composants d'interface factices des tests (Setting, Modal, Dropdown, Toggle…) pour tester le panneau et les modales.
4. Tests sur fixture et sur le coffre réel.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
La synchronisation des relations existait ; ajout : liste Relations de la définition d'un type (describeField dans panel.ts), séparée de Champs, avec origine des champs hérités. Le faux runtime des tests fournit désormais Setting, Modal, FuzzySuggestModal, Text/TextArea/Dropdown/Toggle/Button rendus dans le DOM.
tests/relations.test.ts (6 cas) : cibles compatibles avec sous-type, plusieurs cibles et cible partagée ; inverse suivi à l'ajout, au retrait, à l'édition du YAML côté cible, et relation symétrique dans les deux sens ; aucune écriture sans inverse ; pas de doublon ; cible absente signalée ; échec d'écriture simulé signalé puis repris par repair() ; liste Relations sur fixture (directe, inverse, symétrique, héritée) et sur le coffre réel (Citations, Sources, Personnes, Idées, Notes avec cardinalité une seule).
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Les relations acceptent plusieurs notes du type cible ou d'un sous-type, et une cible peut être liée depuis plusieurs fiches. Avec inverse, chaque ajout ou retrait, depuis le panneau ou dans le YAML, met à jour la cible ; sans inverse, rien n'est écrit sur la cible. Il n'y a pas de doublon ; une cible absente ou un échec d'écriture est signalé, et la commande de réparation reprend l'opération.
Ajout : dans la définition d'un type, le panneau liste les Relations avec leur libellé, type cible, cardinalité et inverse ou caractère symétrique.
Vérifié par tests/relations.test.ts (6 cas, dont le coffre réel). Le faux runtime des tests rend maintenant les composants d'interface dans le DOM.
<!-- SECTION:FINAL_SUMMARY:END -->
