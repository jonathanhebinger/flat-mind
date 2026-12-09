---
id: TASK-49
title: Traduire les libellés des champs système selon la langue d’Obsidian
status: Done
assignee:
  - '@claude'
created_date: '2026-12-09T16:01:00Z'
updated_date: '2026-12-09T16:55:00Z'
labels:
  - presentation
  - localisation
milestone: m-1
dependencies: []
references:
  - src/types/model.ts
  - src/presentation/panel.ts
  - src/presentation/layout-view.ts
  - src/presentation/layout-modal.ts
  - src/journal/period.ts
  - manifest.json
  - https://github.com/obsidianmd/obsidian-api/blob/master/obsidian.d.ts
documentation:
  - README.md
priority: medium
type: enhancement
ordinal: 48000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Un même coffre doit pouvoir être utilisé sur des appareils dont Obsidian est réglé dans des langues différentes. Les surfaces Flat Mind affichent aujourd’hui des libellés français, anglais ou issus directement des clés. La traduction concerne l’affichage des propriétés système et dérivées, avec les clés et valeurs existantes comme contrat de données commun.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Les libellés suivent automatiquement la langue d’interface choisie dans Obsidian sur ordinateur et mobile. Le premier lot couvre le français et l’anglais, avec l’anglais par défaut pour une langue non traduite ou une API de langue indisponible. Un changement de langue est pris en compte au rechargement applicable d’Obsidian.
- [x] #2 Tous les champs système exposés par Flat Mind reçoivent le même libellé dans le panneau, l’éditeur de disposition, l’en-tête et le pied de note, ainsi que dans les menus ou alertes qui les nomment. Couvrir les clés d’identité, de hiérarchie, de dates, de journal et de définition de type effectivement affichées, ainsi que le champ dérivé `Enfants`.
- [x] #3 Le français affiche par exemple `Nom` et `Créé le`, l’anglais `Name` et `Created on`. Dans les deux langues, les clés YAML canoniques restent `Name` et `Créé le`. Les libellés et les valeurs saisis dans les champs personnalisés restent ceux définis par l’utilisateur.
- [x] #4 Afficher ou changer la langue ne réécrit aucun fichier. Éditer une valeur ou enregistrer une disposition sous un libellé traduit écrit les clés canoniques existantes. Les dispositions, relations, templates, identifiants, valeurs de journal et intégrations existants restent lisibles avec la même sémantique.
- [x] #5 Les tests couvrent les deux langues, une locale non traduite ou l’API indisponible, une clé de date déjà en français, un champ personnalisé et une édition suivie d’une sauvegarde du layout. Vérifier la compatibilité avec la version minimale déclarée. L’API publique `getLanguage()` est disponible depuis Obsidian 1.8.7, tandis que le manifeste déclare actuellement 1.7.2.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. src/core/i18n.ts : libellés fr et en des clés système et dérivées ; detectLanguage avec getLanguage (1.8.7+), sinon localStorage language (versions antérieures), sinon anglais ; langue relue au chargement du plugin.
2. Utiliser systemLabel dans le panneau, layoutEntries (modale, en-tête, pied) et les alertes qui nomment une clé.
3. Tests : fr, en, locale non traduite, API indisponible, champ personnalisé, disposition enregistrée sous libellés anglais.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Compatibilité 1.7.2 : getLanguage est lu par import namespace (obsidian.getLanguage), donc absent sans erreur sur les versions anciennes ; repli sur localStorage.getItem('language'), qu'Obsidian utilise pour sa langue (absent = anglais). Le bundle de production se construit.
Couverture : id, Name, Type, Parents, Enfants, aliases, ShowAtRoot, HiddenInTree, Créé le, Modifié le, Période, Début, Fin, et pour les définitions de type Fields, Extends, Template, Layout. renderGeneric traduit les clés système affichées hors type (aliases, journal). Les libellés de la disposition viennent de layoutEntries, partagé par la modale, l'en-tête et le pied.
Non traduit : le reste de l'interface du plugin, qui reste en français, et les mentions techniques de la clé YAML dans l'explorateur (« (HiddenInTree) »), qui désignent volontairement la clé à modifier.
Vérification : tests/i18n.test.ts 4/4 ; aucun fichier modifié à l'affichage ; la disposition enregistrée en anglais garde Créé le et Modifié le.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Les propriétés système et Enfants s'affichent dans la langue d'Obsidian (français ou anglais, anglais par défaut) dans le panneau, l'éditeur de disposition, l'en-tête et le pied. La langue vient de getLanguage quand Obsidian la fournit (1.8.7+), sinon du réglage local des versions antérieures, et est relue au chargement. Les clés YAML restent canoniques : rien n'est réécrit, et les éditions et dispositions enregistrent les clés existantes. Les champs personnalisés gardent leur nom.
<!-- SECTION:FINAL_SUMMARY:END -->
