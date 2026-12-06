# Flat Mind

Flat Mind est un plugin Obsidian pour naviguer dans des notes à plusieurs parents, éditer des fiches typées et tenir un journal. Cette spécification sert de relais pour le développement.

## Organisation des données

- Les notes restent des fichiers Markdown à plat. Le frontmatter YAML contient les valeurs, le type et les relations nécessaires pour comprendre chaque note. Les modèles définissent les champs. Les valeurs d’une fiche sont explicites dans son propre frontmatter.
- `Name` est le titre affiché. Sa modification renomme aussi le fichier Markdown au format `<titre> · <id>.md` et met à jour les liens Obsidian. Le suffixe reste stable et correspond à `id`. La valeur `0` est réservée aux notes système créées par défaut et peut être partagée entre elles. Le lien vers le fichier distingue ces notes système. Les alias peuvent servir à la recherche par titre ou ancien titre.
- `Créé le` contient l’horodatage de création. `Modifié le` est une liste chronologique qui conserve **tous** les horodatages de modification. Chaque modification de contenu observée, dans les propriétés ou le corps de la note, ajoute une entrée. L’écriture de l’historique lui-même ne crée pas d’entrée supplémentaire.

## Dossier Flat Mind

Flat Mind ne lit et ne modifie que les fichiers d’un seul dossier du coffre, `Flat Mind` par défaut, et de ses sous-dossiers. Ce dossier regroupe les fiches, les notes de type, les templates et le journal. Les fiches et les types peuvent y rester à plat. Le journal et les templates occupent des sous-dossiers. Les autres dossiers des réglages sont relatifs à ce dossier. Un fichier situé ailleurs, par exemple `AGENTS.md` ou un dossier d’outils, reste un fichier Obsidian ordinaire et n’apparaît dans aucune vue de Flat Mind. Un lien vers un tel fichier n’est pas résolu par Flat Mind et apparaît comme parent introuvable.

Le plugin ne migre et ne déplace aucun fichier existant. Pour reprendre un coffre existant :

1. Créer le dossier `Flat Mind`, ou choisir un autre dossier dans **Paramètres → Flat Mind → Dossier Flat Mind**.
2. Dans l’explorateur de fichiers d’Obsidian, y déplacer les fiches et les notes de type. Déplacer aussi les templates, dans le sous-dossier réglé (`Système/Templates` par défaut), et le dossier du journal (`☀️ Journal`). Laisser dehors les fichiers techniques.
3. Garder activée l’option Obsidian de mise à jour automatique des liens internes pendant le déplacement. Vérifier ensuite que les liens de `Parents` pointent toujours vers leurs notes. L’explorateur signale un parent introuvable par un avertissement.

## Modules activables

| Module | Comportement attendu |
| --- | --- |
| Explorateur | Affiche une arborescence à partir de `Parents`. La même note apparaît sous chacun de ses parents. La déposer sous un autre parent ajoute un lien à `Parents` et conserve les liens existants. L’explorateur fonctionne aussi avec des notes sans type. `ShowAtRoot: true` affiche aussi la note à la racine. `HiddenInTree: true` masque la note dans toutes ses occurrences, même si elle porte `ShowAtRoot`. Ses enfants restent sous leurs autres parents visibles, ou à la racine s’ils n’en ont pas. Le menu contextuel masque ou réaffiche une note. La barre d’outils affiche temporairement les notes masquées. Les dossiers physiques ont un pictogramme de dossier ; cliquer sur un dossier le plie ou le déplie sans modifier `Parents`. Les notes sans parent visible rangées dans un sous-dossier sont regroupées sous ce dossier. Le titre d’une note l’ouvre, et son chevron affiche ses enfants. L’info-bulle donne le chemin de la note. Le dossier s’affiche aussi à côté du titre quand deux notes voisines portent le même titre. |
| Types et relations | Un type est enregistré par note. Un dossier ou un parent peut le préremplir à la création. Il reste stable après un déplacement ou un reclassement. Un type peut hériter des champs d’un autre type et utiliser un template. Les fiches incomplètes sont permises. |
| Présentation | Le panneau latéral propose l’ensemble des propriétés à la consultation et à l’édition. L’en-tête de la note affiche les champs sélectionnés et ordonnés dans la disposition du type. Ce module s’appuie sur les types. |
| Journal | Fonctionne sans l’explorateur ni les fiches documentaires. Les notes de jour, semaine, mois et année occupent un seul sous-dossier `☀️ Journal` du dossier Flat Mind, à plat. Chaque type de période peut avoir son propre template. |

### Types de champs

| Type | Valeur dans le frontmatter | Édition dans la fiche |
| --- | --- | --- |
| `bool` | `true` ou `false` | Case à cocher avec action pour vider le champ. |
| `number` | Nombre YAML entier ou décimal, par exemple `3.5` | Saisie numérique. La virgule locale est acceptée dans l'interface et le nombre reste numérique dans le fichier. |
| `text` | Chaîne YAML | Saisie courte par défaut. Options `multiligne` pour du texte plus long et `URL` pour un lien externe validé. |
| `date` | Jour civil `2026-12-05` | Calendrier. |
| `datetime` | Date et heure locales `2026-12-05T09:30:00` pour une saisie manuelle | Calendrier et champ horaire associés. |
| `time` | Heure seule, en texte YAML comme `"09:30"` | Champ horaire au format 24 heures. |
| `select` | Valeur parmi les options du type, ou liste YAML en mode multiple | Menu de sélection. En mode multiple, ajout et retrait des choix directement dans la ligne. |
| `relation` | Liste YAML de wikiliens cités vers des notes | Recherche parmi les notes du type cible et ajout ou retrait des liens dans la ligne. |

`date`, `datetime` et `time` sont trois types de données. Leurs contrôles de calendrier et d'heure sont réutilisables. Les formats de `date` et de `datetime` manuel suivent les [propriétés Obsidian](https://obsidian.md/help/properties). `Créé le` et les entrées de `Modifié le` enregistrent des instants ISO 8601 en UTC, par exemple `2026-12-05T08:30:00Z`, et sont en lecture seule dans la fiche.

La cardinalité est une option du champ. Prévoir des listes de texte libre et de `datetime`, ainsi que les sélections et relations multiples, sous forme de listes YAML. `Modifié le` est une liste de `datetime`. Laisser `tags` et `aliases` dans leur format natif Obsidian.

Une relation plusieurs-à-plusieurs peut relier une citation à plusieurs personnes et plusieurs sources. Si l'inverse est activé, chaque ajout ou retrait met aussi à jour le lien inverse dans le frontmatter de chaque note liée.

### Édition des valeurs et définition des champs

- **Valeurs dans la fiche.** L'édition se fait directement dans la ligne, depuis le panneau latéral ou l'en-tête pour les champs qui y figurent. Le même champ utilise le même contrôle sur les deux surfaces. Un calendrier ou un menu peut s'ouvrir à côté du champ. En cas de saisie invalide, afficher l'erreur près du champ et garder la valeur enregistrée. Un champ vide est distinct de `false` et de `0`.
- **Définition dans une fenêtre modale.** Depuis la gestion d'un type, ouvrir une modale pour créer ou modifier un champ. Elle propose le libellé, la clé YAML, le type et les options pertinentes, dont les choix autorisés, la cardinalité, le type cible et le lien inverse. La clé reste stable quand le libellé change. Pour un champ hérité, indiquer son type d'origine et ouvrir sa définition depuis ce type. La modale enregistre la définition du type. Un changement incompatible est signalé, et les valeurs existantes restent dans les fiches.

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

## Développement

Prérequis : Node.js 20 ou plus récent.

```bash
npm install          # dépendances
npm run build        # vérification TypeScript puis main.js
npm test             # tests (runtime Obsidian simulé en mémoire)
npm run dev          # reconstruction continue de main.js
npm run deploy       # build puis copie de main.js, manifest.json et styles.css dans le coffre de test
```

`npm run deploy` copie vers le dossier indiqué par la variable `FLAT_MIND_PLUGIN_DIR`, ou à défaut par `pluginDir` dans `deploy.local.json` (non versionné) :

```json
{ "pluginDir": "C:/chemin/du/coffre/.obsidian/plugins/flat-mind" }
```

### Vérifier le chargement dans un coffre de test

1. Lancer `npm run deploy` (ou copier `main.js`, `manifest.json` et `styles.css` dans `<coffre>/.obsidian/plugins/flat-mind/`).
2. Dans Obsidian : **Paramètres → Modules complémentaires**, désactiver le mode restreint si besoin, puis actualiser la liste et activer **Flat Mind**.
3. Ouvrir la palette de commandes et taper « Flat Mind » : les commandes des modules actifs apparaissent (« Ouvrir l'explorateur », « Journal : aujourd'hui »…).
4. **Paramètres → Flat Mind** : chaque module a un interrupteur. Désactiver un module retire immédiatement ses commandes, ses vues, son icône du ruban et ses abonnements ; le réactiver les rétablit sans redémarrer Obsidian. Présentation nécessite Types et relations.
