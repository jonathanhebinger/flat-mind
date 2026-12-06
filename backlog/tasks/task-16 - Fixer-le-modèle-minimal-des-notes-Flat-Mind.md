---
id: TASK-16
title: Fixer le modèle minimal des notes Flat Mind
status: Done
assignee:
  - '@claude'
created_date: '2026-12-05T11:46:00Z'
updated_date: '2026-12-06T10:06:00Z'
labels:
  - socle
  - simplification
milestone: m-0
dependencies: []
documentation:
  - README.md
priority: high
type: docs
ordinal: 1500
---

## Description

<!-- SECTION:DESCRIPTION:BEGIN -->
Le produit sert à configurer quelques types de fiche, puis à écrire et retrouver les notes au quotidien. Il faut donner au prochain agent une seule convention cible pour que l'explorateur et les fiches démarrent sur des bases simples.
<!-- SECTION:DESCRIPTION:END -->

## Acceptance Criteria
<!-- AC:BEGIN -->
- [x] #1 Le README décrit une convention cible unique pour le titre, l'identifiant stable, `Parents`, le type, les valeurs et les liens des fiches. Il distingue les règles du plugin des définitions et templates que l'utilisateur peut modifier.
- [x] #2 Un exemple Markdown de type Citation et de fiche Citation montre les champs, les liens vers une personne et une source, le choix des champs d'en-tête et le template facultatif.
- [x] #3 L'exemple Citation est complet avec un type autonome et indique quelles conventions sont fournies par le plugin. L'héritage reste réservé à un cas concret de partage de champs entre deux types.
- [x] #4 Le README distingue la convention cible de la reprise du coffre existant et rattache la reprise des anciens champs et notes système à un ticket de migration ponctuelle.
<!-- AC:END -->

## Implementation Plan

<!-- SECTION:PLAN:BEGIN -->
1. Relire le README, le modèle actuel (src/types) et les notes de type du coffre (Citations, Sources, Personnes, Type, File).
2. Rédiger dans le README une convention cible unique : fiche (id, Name, aliases, Type, Parents, valeurs, liens), note de type reconnue par Fields (Fields, Header, Template, Extends), champs (Key, Name, Type, Multiple, options), relations avec Inverse déclaré des deux côtés.
3. Séparer ce que fournit le plugin de ce que l'utilisateur modifie.
4. Exemple Citation complet et autonome : type, côté inverse dans Personne, template facultatif, fiche.
5. Héritage limité au partage réel de champs, avec un exemple.
6. Section de reprise : chaque ancien élément renvoyé à TASK-17, le journal à TASK-14 ; décisions déjà prises consignées.
<!-- SECTION:PLAN:END -->

## Implementation Notes

<!-- SECTION:NOTES:BEGIN -->
Choix proposés dans la convention, à valider par l'utilisateur : une note de type se reconnaît à la présence de Fields (plus de méta-types Type · 0 / File · 0) ; un champ n'a plus d'id, sa Key est son identité stable ; l'ordre de Fields remplace FieldOrder ; Header (liste de clés) remplace Layout ; une relation est un champ de type relation (Target, Multiple, Inverse) déclaré des deux côtés, au lieu de Relations Left/Right/Authority ; les valeurs de relation sont toujours des listes ; les clés gardent le préfixe du type (une clé = une propriété Obsidian dans tout le coffre). Le code actuel de src/types lit encore l'ancien format : TASK-6, 8, 9, 10 et 15 devront implémenter celui-ci. Les décisions déjà données (préremplissage, agrégats du journal, alias, reprise manuelle) sont consignées dans « Décisions prises ».
<!-- SECTION:NOTES:END -->

## Final Summary

<!-- SECTION:FINAL_SUMMARY:BEGIN -->
Le README porte une convention cible unique : fiches (id, Name, aliases, Type, Parents, valeurs explicites, format des liens), notes de type reconnues par Fields (Fields, Header, Template, Extends), champs (Key stable, Name, Type, Multiple, options) et relations avec inverse déclaré des deux côtés. Un tableau sépare ce que fournit le plugin de ce que l'utilisateur définit. L'exemple Citation est autonome : type, côté inverse dans Personne, template facultatif et fiche. L'héritage est réservé au partage réel de champs. Une section de reprise renvoie chaque ancien élément à TASK-17, et le journal à TASK-14. À suivre : le code des types lit encore l'ancien format ; TASK-6 et suivantes implémenteront celui-ci.
<!-- SECTION:FINAL_SUMMARY:END -->
