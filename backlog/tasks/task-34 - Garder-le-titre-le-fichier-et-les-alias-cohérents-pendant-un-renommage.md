---
id: TASK-34
title: Garder le titre, le fichier et les alias cohérents pendant un renommage
status: Done
assignee:
  - '@claude'
created_date: '2026-12-09T15:32:00Z'
updated_date: '2026-12-09T15:53:00Z'
labels:
  - stabilisation
  - identite
  - renommage
dependencies: []
references:
  - TASK-5
  - src/identity/module.ts
  - src/identity/rename.ts
priority: high
type: bug
ordinal: 33000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Si Name passe d'Alpha à Beta puis à Gamma pendant le premier renommage, le YAML peut conserver Gamma tandis que le fichier et les alias s'arrêtent à Beta.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Deux éditions successives pendant un renommage aboutissent à la dernière valeur valide dans Name, le nom du fichier et l'alias de titre, avec le même id.
- [x] #2 Les alias personnels et les wikiliens concernés restent valides. Une édition déjà traitée ne déclenche pas de boucle.
- [x] #3 Un refus ou un échec d'écriture indique l'état réel et permet une nouvelle tentative. Un test retarde explicitement le premier renommage et saisit un second titre.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Après chaque passe de renommage, relire Name et relancer avec la dernière valeur (profondeur bornée).
2. Refus : ne rétablir l'ancien titre que si Name vaut encore la valeur refusée.
3. Échec : message avec l'état réel, commande « Renommer le fichier d'après Name ».
4. Test avec un premier renommage retenu explicitement.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Cause : pendant un renommage (busy), onChanged mémorisait la nouvelle valeur de Name mais ne la traitait jamais.
Correctif : applyName enchaîne applyOnce puis relit Name. Une relance n'a lieu que si la valeur diffère du titre appliqué, sur au plus 5 passes. Une édition déjà traitée ne relance donc rien.
Correction annexe : busy gardait l'ancien chemin après le renommage, car file.path avait changé entre-temps ; startPath est désormais capturé.
Échec d'écriture : names reprend l'ancien titre (le prochain changement de la note relance) ; une commande permet de reprendre explicitement.
Vérification : tests/rename-race.test.ts 3/3, qui échouent tous sur l'ancien code ; identity.test.ts inchangé ; suite complète 146 réussis, 2 échecs Clipper préexistants.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Des éditions successives de Name pendant un renommage aboutissent à la dernière valeur valide, pour le fichier, Name et l'alias de titre, avec le même id ; les liens suivent. Un refus ne rétablit l'ancien titre que si Name n'a pas changé depuis. Un échec indique l'état réel et se reprend par la commande « Renommer le fichier d'après Name ».
<!-- SECTION:FINAL_SUMMARY:END -->
