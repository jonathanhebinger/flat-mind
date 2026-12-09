---
id: TASK-37
title: Conserver les modifications observées lors de la mise en arrière-plan
status: In Progress
assignee:
  - '@claude'
created_date: '2026-12-09T15:32:00Z'
updated_date: '2026-12-09T16:00:00Z'
labels:
  - stabilisation
  - horodatage
  - mobile
dependencies: []
references:
  - TASK-11
  - TASK-27
  - src/timestamps/module.ts
priority: medium
type: task
ordinal: 36000
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
L'historique Modifié le attend quatre secondes avant écriture. Une mise en arrière-plan ou une suspension avant ce délai peut laisser des observations uniquement en mémoire. Le comportement sur appareils réels reste à vérifier.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [ ] #1 Provoquer une modification puis mettre Obsidian en arrière-plan avant le délai. Documenter les résultats sur Android et iOS, après reprise et après relance.
- [x] #2 Sur un départ signalé par l'application ou une reprise, les modifications déjà observées sont écrites ou récupérables. Les cas où le système arrête immédiatement le processus sont documentés s'ils ne peuvent pas être couverts.
- [x] #3 Plusieurs modifications le même jour gardent chacune leur entrée au format de date civile. Un échec suivi d'une reprise ne duplique pas l'historique.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Écrire immédiatement l'historique en attente sur visibilitychange, pagehide et quit.
2. Garder les observations non écrites, y compris en cours d'écriture, dans le stockage local de l'appareil ; les reprendre au démarrage.
3. Tests : arrière-plan avant le délai, arrêt brutal puis redémarrage, échec puis reprise sans doublon.
4. Recette Android et iOS avec TASK-31 (utilisateur).
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Fait :
- flush sur visibilitychange (masquée ou visible), pagehide et workspace quit ;
- stockage local de l'appareil par coffre : app.saveLocalStorage depuis 1.8.7, sinon window.localStorage avec le nom du coffre. Il est synchrone et survit à l'arrêt du processus ; une entrée n'en sort qu'une fois écrite dans la note ;
- au démarrage, les entrées des notes encore présentes sont reprises et programmées.
Limite documentée : si le système tue le processus après l'écriture dans la note mais avant la mise à jour du stockage local (fenêtre de quelques millisecondes), l'entrée peut être réécrite au démarrage suivant.
Fake : registerDomEvent branche réellement l'écouteur ; ajout de App.loadLocalStorage et saveLocalStorage et de Vault.getName ; startPlugin vide le stockage local sauf avec keepLocalStorage.
Reste : AC1, essais sur Android et iOS réels (arrière-plan, reprise, relance), à faire dans la recette TASK-31.
Vérification : tests/timestamps-background.test.ts 3/3 ; suite complète 154 réussis, 2 échecs Clipper préexistants.
<!-- SECTION:NOTES:END -->
