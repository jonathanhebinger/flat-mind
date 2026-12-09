---
id: TASK-51
title: Alléger l’onglet Types et rendre la création accessible en un clic
status: Done
assignee:
  - '@claude'
created_date: '2026-12-09T16:30:00Z'
updated_date: '2026-12-09T16:38:00Z'
labels:
  - types
  - presentation
  - mobile
milestone: m-1
dependencies: []
references:
  - TASK-21
  - TASK-31
  - src/types/view.ts
  - src/types/ui.ts
  - src/types/module.ts
  - tests/types-view.test.ts
  - styles.css
documentation:
  - README.md
priority: medium
type: enhancement
ordinal: 50000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Dans l’onglet Types, les lignes File et Type se mélangent aux types utilisés pour classer les fiches. Le bouton Nouveau type occupe une rangée et l’action Nouvelle fiche est disponible seulement après dépliage. Le panneau doit mettre les types d’usage courant et leurs actions à portée directe.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 L’onglet affiche les types ordinaires et masque les notes de type système d’identifiant réservé `0`, notamment `File · 0` et `Type · 0`. La règle repose sur l’identité système. Un type utilisateur homonyme garde sa ligne. Les types système restent résolus dans le registre et dans `Extends`.
- [x] #2 Une icône compacte dans la barre de l’onglet remplace le grand bouton « Nouveau type ». Elle porte un libellé accessible « Créer un type », reste utilisable quand la liste est vide et ouvre le parcours de création du type. La création rafraîchit la liste et ouvre la définition comme aujourd’hui.
- [x] #3 Chaque ligne de type propose une action compacte « Nouvelle fiche » utilisable même lorsqu’elle est repliée. Elle ouvre la modale habituelle avec le type de la ligne présélectionné. La ligne ne présente qu’un seul raccourci visible pour cette action. Un menu contextuel peut reprendre les actions utiles.
- [x] #4 Les raccourcis sont accessibles au clavier, au clic et au toucher et portent des infobulles ou des noms accessibles. Les activer ne replie pas le type et n’ouvre pas sa définition. Le titre, le chevron, le compteur et les erreurs conservent leurs rôles.
- [x] #5 Les tests couvrent un onglet avec uniquement des types système, un type utilisateur homonyme, l’héritage d’un type visible depuis un type système et la création d’une fiche depuis une ligne repliée. L’onglet fonctionne toujours avec l’explorateur désactivé.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Masquer les types d'identifiant 0 (existingId), sans toucher au registre.
2. Icône « Créer un type » dans une barre nav-header compacte.
3. Icône « Nouvelle fiche » par ligne, active même repliée ; menu contextuel Nouvelle fiche / Ouvrir la définition.
4. Tests : types système seuls, homonyme, héritage d'un type système, création depuis une ligne repliée.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Règle : notes.existingId(type) === "0" (id du frontmatter, sinon suffixe du nom de fichier), donc File · F1 reste listé. Le registre et Extends ne changent pas.
Barre : icône plus (.flat-mind-type-create, « Créer un type »), présente aussi quand la liste est vide. Ligne : icône file-plus (.flat-mind-type-new, « Nouvelle fiche « Type » »), seul raccourci visible ; stopPropagation, ni dépliage ni ouverture. Le bouton du corps déplié est retiré.
Clavier, clic et toucher passent par activatable. Explorateur désactivé dans les tests.
Vérification : tests/types-view.test.ts 7/7 ; suite complète verte hors Clipper.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
L'onglet Types ne montre plus les types système d'identifiant 0 ; ils restent résolus dans le registre et Extends, et un homonyme utilisateur garde sa ligne. Une icône « Créer un type » remplace le grand bouton. Chaque ligne a une icône « Nouvelle fiche », utilisable repliée, qui ne déplie ni n'ouvre le type. Un menu contextuel reprend ces actions ; tout est accessible au clavier et au toucher.
<!-- SECTION:FINAL_SUMMARY:END -->
