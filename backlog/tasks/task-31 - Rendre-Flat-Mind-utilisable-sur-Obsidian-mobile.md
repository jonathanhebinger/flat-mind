---
id: TASK-31
title: Rendre Flat Mind utilisable sur Obsidian mobile
status: In Progress
assignee:
  - '@claude'
created_date: '2026-12-09T09:30:00Z'
updated_date: '2026-12-09T09:45:00Z'
labels:
  - mobile
  - explorateur
  - presentation
  - journal
milestone: m-1
dependencies: []
references:
  - manifest.json
  - src/explorer/view.ts
  - src/presentation/panel.ts
  - src/presentation/layout-modal.ts
  - https://docs.obsidian.md/plugins/mobile
documentation:
  - README.md
priority: high
type: feature
ordinal: 30000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Flat Mind doit permettre de remplir et parcourir le même coffre sur Android et iOS. Le manifeste autorise déjà le chargement mobile. Plusieurs actions du panneau, du layout et de l'explorateur reposent actuellement sur des gestes de souris et doivent être utilisables sur écran tactile.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Le même build s'installe et s'active dans Obsidian sur Android et iOS. Les modules activés démarrent sans erreur et leurs chemins d'exécution mobiles sont compatibles avec les API disponibles. Les versions d'Obsidian testées sont consignées.
- [ ] #2 Au toucher, on déplie l'arbre, ouvre une note, retrouve une fiche sous deux parents et peut ajouter ou retirer un parent. Les actions essentielles sont accessibles sans clic droit ni glisser-déposer.
- [ ] #3 Les fiches et les types peuvent être créés et édités sur téléphone. Le panneau et les modales restent utilisables en portrait avec le clavier affiché. La sélection, la création et le retrait d'une relation fonctionnent avec le même frontmatter et les mêmes règles d'inverse que sur ordinateur.
- [x] #4 Des actions tactiles permettent de réordonner les champs du panneau et de déplacer ou réordonner un élément entre En-tête, Pied de note et Masqué. Le rendu dans la note reflète la disposition enregistrée.
- [ ] #5 Le journal ouvre ou crée la note du jour et permet de naviguer vers les jours et semaines voisins. La suppression depuis Flat Mind affiche sa confirmation détaillée et applique le même nettoyage des liens que sur ordinateur.
- [ ] #6 Les réglages restent utilisables sur téléphone et l'export JSON Web Clipper peut être récupéré depuis Flat Mind. Les notes et réglages conservent le même format entre ordinateur et mobile.
- [ ] #7 Valider les parcours principaux dans un coffre de test sur un appareil Android et un appareil iOS réels. Documenter l'installation du build et les résultats des essais. Vérifier également l'explorateur et le glisser-déposer sur ordinateur.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Auditer les API : aucune API Node/Electron dans src ni dans main.js (test statique).
2. Remplacer les gestes souris par des taps : bouton ⋯ des lignes de l'explorateur (menu du clic droit), Monter/Descendre sur la poignée des champs du panneau, boutons Monter/Descendre dans l'éditeur de disposition.
3. CSS tactile : actions visibles sans survol, cibles agrandies, panneau en une colonne sur écran étroit.
4. README : section mobile et installation.
5. Validation sur appareils Android et iOS réels (utilisateur), puis consigner versions et résultats.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Fait (commit TASK-31 partiel) :
- Explorateur : bouton ⋯ par ligne de note et de dossier, même menu que le clic droit (iOS n'émet pas contextmenu à l'appui long). Le tap sur la ligne ouvre toujours la note.
- Panneau : un tap sur la poignée ouvre Monter / Descendre parmi les champs du même type propriétaire ; mouseup remet draggable à false.
- Disposition : boutons Monter / Descendre par zone, en plus du menu de zone.
- CSS : body.is-mobile et @media (hover: none) ; une colonne sous 480 px.
- Tests : tests/mobile.test.ts, 4 tests (taps simulés dans jsdom, audit des API). main.js ne requiert que obsidian.
Reste ouvert :
- AC1, AC2, AC3, AC5, AC7 : essais sur Android et iOS réels, impossibles depuis cette session. Les parcours existent (menus, création, relations, journal, suppression) ; seul le rendu en portrait avec clavier n'est vérifiable que sur appareil.
- AC6 : l'export JSON du Web Clipper dépend de TASK-18 (autre session) ; vérifier qu'il passe par un fichier du coffre plutôt qu'un téléchargement navigateur.
<!-- SECTION:NOTES:END -->
