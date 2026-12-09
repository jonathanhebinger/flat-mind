---
id: TASK-41
title: Rendre les contrôles Flat Mind accessibles au clavier
status: Done
assignee:
  - '@claude'
created_date: '2026-12-09T15:32:00Z'
updated_date: '2026-12-09T16:12:00Z'
labels:
  - stabilisation
  - accessibilite
  - presentation
dependencies: []
references:
  - TASK-23
  - src/presentation/controls.ts
  - src/explorer/view.ts
  - src/journal/module.ts
priority: medium
type: enhancement
ordinal: 40000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Plusieurs contrôles affichés comme boutons ou liens sont des éléments qui répondent au clic uniquement. Cela laisse des actions ordinaires hors du parcours clavier malgré la navigation déjà disponible dans l'arbre.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Tab atteint les actions d'ajout, d'ouverture et de retrait de relation, les commandes de la barre d'explorateur et les liens de navigation du journal. Les contrôles portent des noms accessibles.
- [x] #2 Les actions s'activent avec les touches attendues selon qu'il s'agit d'un bouton ou d'un lien. Le focus est visible et reste utilisable après une édition ou la fermeture d'une modale.
- [x] #3 Vérifier le parcours complet au clavier. Le clic, le toucher et la navigation de l'arbre continuent de fonctionner.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Helper activatable (src/ui/a11y.ts) : rôle, tabindex, nom accessible ; Entrée pour un lien, Entrée et Espace pour un bouton ; déclenche le même click.
2. L'appliquer aux contrôles qui ne répondaient qu'au clic : iconButton, étiquettes et × de relation, barre de l'explorateur, effacer le filtre, journal, vue des types, définitions et poignées du panneau, libellés de disposition.
3. Focus : un seul arrêt de Tab dans l'arbre (la ligne courante), menu par Menu ou Maj+F10, retour du focus après une édition ou la fermeture du sélecteur ; style focus-visible.
4. Tests clavier : panneau, explorateur, journal, helper.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Les vrais <button> et <a href> ne sont pas modifiés ; les autres éléments reçoivent role, tabindex=0 et un aria-label précis (Ouvrir X, Retirer X, Modifier <champ>, Précédent ou Suivant : période).
Arbre : tabindex itinérant (une ligne à 0, les autres à -1) ; les flèches gardent leur comportement. Le bouton ⋯ des lignes reste hors du Tab, car la touche Menu ou Maj+F10 ouvre le même menu.
Après Échap, ✓ ou Entrée, le focus revient sur la valeur. Après le sélecteur de cible, il revient sur [data-relation-add] (sauf si l'on crée une note, la fenêtre de création ayant alors le focus).
Vérification : tests/keyboard.test.ts 4/4 ; tests/journal.test.ts ajusté à la nouvelle classe ; suite complète 165 réussis, 2 échecs Clipper préexistants. Le clic et le toucher restent couverts par les tests existants (mobile, explorateur, panneau).
Non vérifié sur l'appareil : le parcours complet avec un lecteur d'écran dans Obsidian.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Les contrôles Flat Mind qui ne répondaient qu'au clic sont atteignables par Tab, avec un nom accessible. Ils s'activent par Entrée (liens) ou par Entrée et Espace (boutons) : relations (ouvrir, retirer, ajouter), barre et filtre de l'explorateur, navigation du journal, vue des types, définitions de champs, libellés de disposition. L'arbre a un seul arrêt de Tab, qui suit la ligne courante, et un menu au clavier. Le focus reste visible et revient sur la valeur ou le bouton d'ajout après une édition ou une modale.
<!-- SECTION:FINAL_SUMMARY:END -->
