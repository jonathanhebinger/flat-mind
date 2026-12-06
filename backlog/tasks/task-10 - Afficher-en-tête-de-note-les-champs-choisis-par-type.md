---
id: TASK-10
title: Composer et afficher le layout complet des fiches
status: Done
assignee:
  - '@claude'
created_date: '2026-12-05T10:57:00Z'
updated_date: '2026-12-06T11:41:00Z'
labels:
  - presentation
milestone: m-1
dependencies:
  - TASK-9
references:
  - src/presentation/layout-modal.ts
  - src/presentation/header.ts
documentation:
  - README.md
priority: high
type: feature
ordinal: 10000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
L'interface actuelle propose uniquement de choisir les champs de l'en-tête. Les anciennes notes de type définissent déjà des placements différents pour le haut et le bas. Il faut retrouver la mise en page par type, directement dans la note.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 L'éditeur de disposition présente trois zones, En-tête, Pied de note et Masqué. Le glisser-déposer permet de réordonner les éléments dans une zone et de les déplacer entre les zones. La disposition est enregistrée par type.
- [x] #2 Les propriétés de base, les champs du type, ses relations et les propriétés dérivées comme Enfants sont disponibles dans l'éditeur. Les champs à plusieurs valeurs peuvent s'afficher en ligne ou en liste.
- [x] #3 En lecture et en aperçu en direct, la note affiche l'en-tête au-dessus du corps et le pied en dessous, dans l'ordre configuré. Les éléments masqués restent visibles depuis le panneau latéral et dans l'éditeur de disposition.
- [x] #4 Les valeurs éditables se modifient dans leur ligne. Les propriétés calculées restent en lecture seule. La liste Enfants se met à jour d'après `Parents` et ne nécessite aucune écriture dans le corps Markdown.
- [x] #5 Le README décrit la disposition cible complète. Une reprise ponctuelle des dispositions existantes préserve l'ordre, la zone et le format utile de leurs propriétés. Vérifier ce passage avec `Sources` ou `Idées`, dont l'ancien `Layout` contient un en-tête et un pied.
- [x] #6 Une relation inverse existante, par exemple Œuvres sur Personnes, peut être placée dans le pied de note et restitue ses liens. Le choix de l'afficher ne change ni les valeurs du frontmatter ni les règles de synchronisation.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Modèle : `Layout` du type = { Header: [...], Footer: [...] }, éléments `clé` ou { Key, Format: list } ; Masqué = le reste. Hérité du type parent le plus proche. Remplace `Header` (sans compatibilité). Clés de base : Name, Type, Parents, Enfants (dérivée), Créé le, Modifié le.
2. Cellules partagées panneau/note (cells.ts) : édition sur place des champs, relations et Parents en étiquettes, lecture seule pour Type, Enfants et dates.
3. Décorations : zone haute et zone basse (aperçu en direct et lecture) ; pas de rendu pendant une saisie.
4. Éditeur de disposition : trois zones En-tête, Pied de note, Masqué ; glisser-déposer dans et entre les zones ; format en ligne/en liste.
5. scripts/migrate-layout.mjs : ancien Layout v3 (jetons base:*, Format) et Header → nouveau Layout, sur les types ; rapport pour les notes non-types.
6. Tests, README, reprise du coffre (Sources, Idées).
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Vérifications (tests/layout.test.ts, 8) : lecture de Layout (zones, formats, héritage, clé inconnue ou en double, ancien format signalé) ; rendu en-tête et pied dans l'ordre, édition sur place d'un choix dans l'en-tête, reste du frontmatter et corps intacts ; Enfants et dates en lecture seule, Enfants suit un nouveau Parents sans écriture ; Œuvres (inverse) dans le pied restitue ses liens sans réécriture ; insertion des bandeaux dans un DOM d'aperçu en direct (avant/après .cm-contentContainer) et de lecture (.mod-header/.mod-footer), sans doublon et sans interrompre une saisie ; éditeur à trois zones, glisser-déposer dans et entre les zones, menu de zone, format, Layout écrit, héritage signalé ; script de reprise (ordre, zone, format, non-types laissés, rejouable) et coffre réel (Sources, Idées). Le harnais de test appelait onload deux fois (helpers.ts) : corrigé. Coffre : copie vérifiée (seul Layout change, sur 8 types), puis reprise du coffre identique à la copie pour ces 8 notes ; sauvegarde t10-backup. 8 notes non-types gardent leur ancien Layout (rapport). Non vérifié dans Obsidian même.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
La disposition d'un type passe dans Layout : Header au-dessus du corps et Footer en dessous. Chaque élément est une clé, ou { Key, Format: list } pour une valeur par ligne ; tout le reste est masqué. Layout remplace Header, sans compatibilité, et s'hérite du type parent le plus proche. Les éléments possibles sont les champs, les relations (inverses comprises), Name, Type, Parents, Créé le, Modifié le et la propriété dérivée Enfants. Les bandeaux de décoration ont désormais une zone haute et une zone basse, en lecture et en aperçu en direct, et ne se redessinent pas pendant une saisie. Les cellules de valeur sont partagées entre le panneau et la note (cells.ts) : un champ s'édite dans sa ligne avec le même contrôle, tandis que Type, Enfants et les dates restent en lecture seule. Enfants est calculé depuis Parents. L'éditeur de disposition propose trois zones (En-tête, Pied de note, Masqué) avec glisser-déposer, un menu de zone et une bascule de format. scripts/migrate-layout.mjs a repris les 8 types du coffre (Sources, Idées…) en gardant ordre, zone et format. README : section Disposition. Reste à voir dans Obsidian ; les 8 notes non-types à ancien Layout relèvent du nettoyage (TASK-17).
<!-- SECTION:FINAL_SUMMARY:END -->
