---
id: TASK-38
title: Retrouver les fiches par alias dans les sélecteurs et l'explorateur
status: Done
assignee:
  - '@claude'
created_date: '2026-12-09T15:32:00Z'
updated_date: '2026-12-09T16:03:00Z'
labels:
  - stabilisation
  - explorateur
  - recherche
dependencies: []
references:
  - TASK-23
  - TASK-24
  - TASK-28
  - src/ui/suggest.ts
  - src/explorer/view.ts
priority: medium
type: enhancement
ordinal: 37000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Rechercher un alias distinct du titre laisse aujourd'hui le sélecteur vide. Dans une relation, seul Créer est proposé, ce qui facilite les doublons. L'explorateur ne propose pas de filtre rapide.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Les sélecteurs de note et de relation trouvent une fiche existante par Name, son nom de fichier ou un alias Obsidian. Les résultats existants restent avant l'action Créer et les cibles incompatibles restent exclues.
- [x] #2 Un filtre rapide par titre ou alias est disponible dans l'explorateur. Le chemin distingue les homonymes. Le filtre respecte le bouton d'affichage des notes masquées et s'efface pour revenir à l'arbre.
- [x] #3 Les tests couvrent un alias différent du titre, une note à plusieurs parents, un homonyme et une note masquée.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. NoteService.aliases et searchText (titre, nom de fichier, alias) ; les sélecteurs cherchent dans ce texte et montrent les alias.
2. Explorateur : filtre rapide en liste à plat, sans accents, notes masquées selon le bouton, Échap et croix pour revenir à l'arbre.
3. Tests : alias, plusieurs parents, homonymes, note masquée, cible incompatible.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Cause : getItemText ne contenait que le titre et le nom de fichier ; la recherche par alias ne trouvait donc rien, et seul Créer était proposé.
Sélecteurs : les cibles incompatibles restent exclues, car la liste des candidats n'a pas changé ; Créer reste en dernier.
Filtre : basé sur hierarchy.paths et isMasked ; chaque note figure une seule fois avec son chemin relatif, le badge ×N et l'alias trouvé ; clic, menu ⋯ et clic droit fonctionnent comme dans l'arbre.
Vérification : tests/alias-search.test.ts 2/2 ; suite complète 156 réussis, 2 échecs Clipper préexistants.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Les sélecteurs de note et de relation trouvent une fiche par Name, nom de fichier ou alias ; les résultats précèdent Créer et les cibles incompatibles restent exclues. L'explorateur a un filtre rapide par titre ou alias : liste à plat avec chemins, notes masquées selon le bouton, Échap pour revenir à l'arbre.
<!-- SECTION:FINAL_SUMMARY:END -->
