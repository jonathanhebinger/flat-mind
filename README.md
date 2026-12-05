# Flat Mind

Flat Mind est un plugin Obsidian pour naviguer dans des notes à plusieurs parents, éditer des fiches typées et tenir un journal. Cette spécification sert de relais pour le développement.

## Organisation des données

- Les notes restent des fichiers Markdown à plat. Le frontmatter YAML contient les valeurs, le type et les relations nécessaires pour comprendre chaque note. Les modèles définissent les champs. Les valeurs d’une fiche sont explicites dans son propre frontmatter.
- `Name` est le titre affiché. Sa modification renomme aussi le fichier Markdown au format `<titre> · <id>.md` et met à jour les liens Obsidian. Le suffixe reste stable et correspond à `id`. La valeur `0` est réservée aux notes système créées par défaut et peut être partagée entre elles. Le lien vers le fichier distingue ces notes système. Les alias peuvent servir à la recherche par titre ou ancien titre.
- `Créé le` contient l’horodatage de création. `Modifié le` est une liste chronologique qui conserve **tous** les horodatages de modification. Chaque modification de contenu observée, dans les propriétés ou le corps de la note, ajoute une entrée. L’écriture de l’historique lui-même ne crée pas d’entrée supplémentaire.

## Modules activables

| Module | Comportement attendu |
| --- | --- |
| Explorateur | Affiche une arborescence à partir de `Parents`. La même note apparaît sous chacun de ses parents. La déposer sous un autre parent ajoute un lien à `Parents` et conserve les liens existants. L’explorateur fonctionne aussi avec des notes sans type. |
| Types et relations | Un type est enregistré par note. Un dossier ou un parent peut le préremplir à la création. Il reste stable après un déplacement ou un reclassement. Un type peut hériter des champs d’un autre type et utiliser un template. Les fiches incomplètes sont permises. |
| Présentation | Le panneau latéral propose l’ensemble des propriétés à la consultation et à l’édition. L’en-tête de la note affiche les champs sélectionnés et ordonnés dans la disposition du type. Ce module s’appuie sur les types. |
| Journal | Fonctionne sans l’explorateur ni les fiches documentaires. Les notes de jour, semaine, mois et année occupent un seul dossier `☀️ Journal`, à plat. Chaque type de période peut avoir son propre template. |

### Champs et relations

Prévoir des champs texte, nombre, case à cocher, sélection, date/heure, liste de dates/heures et relation typée. Une relation plusieurs-à-plusieurs peut relier une citation à plusieurs personnes et plusieurs sources. Si l’inverse est activé pour cette relation, le lien inverse est aussi écrit dans le frontmatter de chaque note liée. Un ajout ou un retrait doit tenir les deux côtés à jour. Les liens inverses activés sont lisibles directement dans les fichiers.

### Journal

Titres de référence `2026-12-05` pour un jour, `2026-W49` pour une semaine ISO, `2026-12` pour un mois et `2026` pour une année. Le frontmatter enregistre le type et les dates de la période. Le raccourci **Aujourd’hui** ouvre la note du jour ou la crée depuis son template. **Précédent** et **Suivant** visent exactement le jour ou la semaine voisine et créent la note si elle manque. Une même période ouvre toujours la même note.

## Reprise du coffre et premier livrable

1. Partir des liens existants dans `Parents` au pluriel. Le coffre contient aussi `Parent` et `Nom` à côté de `Parents` et `Name`. Les accepter en lecture comme données existantes et décider des règles de reprise avant toute réécriture en masse.
2. Afficher l’arborescence existante. Vérifier qu’une note portant deux parents s’ouvre depuis ses deux branches et que les deux entrées pointent vers le même fichier.
3. Ajouter un troisième parent depuis le panneau. Vérifier que les deux parents d’origine restent dans `Parents` et qu’aucun fichier supplémentaire n’est créé. Empêcher la navigation de boucler si les données contiennent un cycle.

Le frontmatter existant contient aussi `Type`, `Extends`, `Fields`, `Relations`, `FieldOrder` et `Layout`. Ces champs serviront de référence pour la reprise des fiches après l’explorateur.

## Décisions à prendre avant les modules suivants

- Priorité de préremplissage si le dossier et le parent proposent des types différents.
- Comportement des notes de semaine, de mois et d’année après création par template. Préciser si elles listent automatiquement les notes de la période et si elles reprennent certaines sections.
- Règle de reprise des anciens chemins du journal et des horodatages déjà présents dans le coffre.
