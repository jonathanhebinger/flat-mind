---
id: TASK-12
title: Ouvrir ou créer les jours du journal à plat
status: Done
assignee:
  - '@claude'
created_date: '2026-12-05T10:57:00Z'
updated_date: '2026-12-06T11:10:00Z'
labels:
  - journal
milestone: m-2
dependencies:
  - TASK-1
documentation:
  - README.md
priority: medium
type: feature
ordinal: 12000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Le journal doit être utilisable avec les autres modules désactivés et reprendre la convention d'un dossier `☀️ Journal` avec toutes les notes de période au même niveau.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Le raccourci `Aujourd'hui` ouvre la note du jour ou la crée une seule fois depuis son template.
- [x] #2 Précédent et Suivant visent le jour calendaire voisin et créent sa note si elle manque.
- [x] #3 La fiche porte son type et sa période explicite dans le frontmatter et reste identifiable après un renommage. Son fichier est directement sous `☀️ Journal` et son titre initial suit `YYYY-MM-DD`.
- [x] #4 Une seconde commande visant le même jour ouvre le même fichier. Le parcours fonctionne avec l'explorateur et les fiches documentaires désactivés.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Vérifier le module Journal existant contre les critères.
2. Tests, journal seul actif : Aujourd'hui (création unique depuis le template, appels simultanés), Précédent et Suivant au changement de mois et d'année, identification par la période après renommage.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Code existant conforme, sans changement. tests/journal.test.ts (bloc TASK-12, 3 cas) avec seul le module Journal actif : deux Aujourd'hui simultanés et un troisième ouvrent le même fichier, créé une fois depuis le template (frontmatter et corps), sous Flat Mind/☀️ Journal/2026-12-06 · <id>.md avec Période, Début, Fin et le parent Journal ; Suivant depuis le 31 décembre crée le 1er janvier, Précédent revient puis recule ; après renommage du fichier, la même date retrouve la note.
Hors critères : une note de jour au format historique sans Période ni Début n'est pas reconnue. Sa reprise relève de TASK-14.
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Le journal fonctionne seul et à plat. Aujourd'hui ouvre la note du jour ou la crée une fois depuis son template ; Précédent et Suivant visent le jour voisin et le créent si besoin. La note porte Période, Début et Fin et reste retrouvée après un renommage.
Vérifié par tests/journal.test.ts (3 cas), sans changement de code.
<!-- SECTION:FINAL_SUMMARY:END -->
