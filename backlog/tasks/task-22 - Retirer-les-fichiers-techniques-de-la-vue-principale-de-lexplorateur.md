---
id: TASK-22
title: Limiter Flat Mind à un dossier dédié
status: Done
assignee:
  - '@claude'
created_date: '2026-12-06T09:32:00Z'
updated_date: '2026-12-06T09:50:00Z'
labels:
  - explorateur
  - coffre
milestone: m-0
dependencies: []
references:
  - src/explorer/parents.ts
  - src/core/notes.ts
  - src/types/registry.ts
  - src/types/relation-sync.ts
documentation:
  - README.md
priority: high
type: enhancement
ordinal: 21000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Tout ce que Flat Mind gère se trouve dans un seul dossier du coffre, nommé `Flat Mind` par défaut. Ce dossier regroupe les fiches, les notes de type, les templates et le journal. Pour un coffre existant, déplacer à la main tous ces fichiers dans ce dossier depuis l'explorateur natif d'Obsidian, puis vérifier les liens. Le plugin ne migre et ne déplace aucun fichier existant.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Flat Mind utilise un seul dossier racine dans le coffre, `Flat Mind` par défaut. Les fiches et les types peuvent rester à plat dans ce dossier. Le journal et les templates peuvent occuper des sous-dossiers de cette même racine.
- [x] #2 L'explorateur, le registre des types et les opérations automatiques de Flat Mind portent exclusivement sur les fichiers de ce dossier et de ses sous-dossiers. Ce périmètre est appliqué avant de lire les métadonnées. Un fichier technique situé ailleurs reste accessible dans Obsidian.
- [x] #3 La création d'une fiche, d'un type ou d'une note de journal place le nouveau fichier dans ce même périmètre. Les fichiers d'un coffre existant sont déplacés à la main.
- [x] #4 Le README décrit le déplacement manuel des fiches, notes de type, templates et notes de journal dans le dossier dédié. Le code de Flat Mind ne contient aucune migration de dossier ni aucun déplacement des fichiers existants.
- [x] #5 Sur une copie du coffre, vérifier qu'après le déplacement manuel une fiche à deux parents reste accessible par ses deux branches, et qu'un fichier Markdown technique conservé hors du dossier reste hors de l'index Flat Mind.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Réglage rootFolder (« Flat Mind » par défaut) ; les autres dossiers des réglages (nouvelles fiches, templates, journal, règles de dossier, templates du journal) deviennent relatifs à ce dossier.
2. NoteService : inScope(path) appliqué par chemin avant toute lecture de métadonnées ; markdownFiles() et resolve() ne voient que le périmètre ; scopedPath() pour composer les chemins de création.
3. Gardes dans les écouteurs (identité, horodatage, relations, panneau, bandeau) : un fichier hors périmètre est ignoré.
4. Création de fiche, de type et de note de journal dans le périmètre (dossier créé au besoin).
5. Explorateur : message quand le dossier est vide ou absent.
6. README : déplacement manuel, aucune migration dans le code.
7. Tests : coffre réel copié sous Flat Mind/ avec fichiers techniques laissés hors du dossier ; fiche à deux parents accessible par ses deux branches ; création dans le périmètre.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Réglage rootFolder (« Flat Mind » par défaut). NoteService.inScope filtre par chemin avant toute lecture du cache (test qui espionne getFileCache) ; markdownFiles() et resolve() ne voient que le périmètre : un lien vers un fichier hors du dossier est signalé comme parent introuvable. Les dossiers des réglages (nouvelles fiches, templates, journal, règles de dossier, templates du journal) sont relatifs au dossier Flat Mind. Gardes ajoutées dans l'identité, l'horodatage, les types et relations, le panneau, le bandeau, les commandes et le glisser-déposer depuis l'explorateur natif. Un vide dans le réglage étend le périmètre à tout le coffre (utilisé par les tests dont la fixture est à la racine). Vérifié sur une copie du coffre réel déplacée sous Flat Mind/ avec AGENTS.md, CLAUDE.md, SKILL.md et copilot/ laissés dehors : Cosmologie des Trous Noirs · 5I s'ouvre depuis ses deux branches, aucun fichier technique n'apparaît. À reprendre dans le clipper (TASK-18, autre session) : le chemin d'enregistrement exporté utilise newNoteFolder sans le préfixe du dossier Flat Mind.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Flat Mind ne lit et ne modifie plus que le dossier Flat Mind (réglable) et ses sous-dossiers. Le périmètre est appliqué par chemin avant toute lecture de métadonnées ; les créations de fiche, de type et de note de journal y sont placées. Aucun déplacement de fichier dans le code : le README décrit le déplacement manuel. Tests : tests/scope.test.ts (6 cas, dont la copie du coffre réel) ; 36 tests au total passent.
<!-- SECTION:FINAL_SUMMARY:END -->
