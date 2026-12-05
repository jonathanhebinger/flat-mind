---
id: TASK-11
title: Conserver toutes les dates de modification dans le frontmatter
status: To Do
assignee: []
created_date: '2026-12-05T10:57:00Z'
updated_date: '2026-12-05T11:32:00Z'
labels:
  - horodatage
milestone: m-1
dependencies:
  - TASK-6
documentation:
  - README.md
priority: medium
type: feature
ordinal: 11000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
L'utilisateur veut disposer de l'historique des horodatages à l'intérieur de la note. Les deux propriétés sont `Créé le` et `Modifié le`.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 `Créé le` enregistre l'horodatage de création d'une nouvelle fiche et reste stable lors des modifications suivantes.
- [ ] #2 `Modifié le` conserve une liste chronologique complète des modifications de contenu observées, propriétés et corps compris. Une modification ajoute une entrée et conserve les entrées précédentes.
- [ ] #3 L'écriture de l'historique ne déclenche pas d'entrée supplémentaire. La reprise des valeurs déjà présentes est définie et vérifiée.
- [ ] #4 Le champ `Créé le` et chaque élément de `Modifié le` sont des horodatages ISO 8601 en UTC. Ces deux champs gérés par le plugin sont visibles en lecture seule.
<!-- AC:END -->
