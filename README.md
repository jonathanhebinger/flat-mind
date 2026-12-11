# Flat Mind

Flat Mind est un plugin Obsidian pour naviguer dans des notes à plusieurs parents, éditer des fiches typées et tenir un journal. Cette spécification sert de relais pour le développement.

## Convention des notes

Cette section fixe la seule convention cible. Le plugin lit et écrit ce format. Les anciens champs du coffre existant relèvent de la reprise (voir [Reprise du coffre existant](#reprise-du-coffre-existant)) et ne font pas partie de la convention.

### Ce que fournit le plugin et ce que l'utilisateur modifie

| Fourni par le plugin, identique dans tous les coffres | Défini et modifié par l'utilisateur |
| --- | --- |
| Les clés réservées des fiches : `id`, `Name`, `Type`, `Parents`, `aliases`, `ShowAtRoot`, `HiddenInTree`, `Créé le`, `Modifié le`, et pour le journal `Période`, `Début`, `Fin`. | Les notes de type : leur nom, leurs champs, leur disposition et leur template. |
| Les clés réservées des notes de type : `Fields`, `Layout`, `Template`, `Extends`, et dans chaque champ `Key`, `Name`, `Type` et ses options. | Les templates : corps de note et valeurs par défaut. |
| Le nom de fichier `<titre> · <id>.md`, l'attribution de `id`, le format des liens et la liste des [types de champs](#types-de-champs). | Les valeurs des fiches, leurs parents et leur type. |
| Le maintien de `aliases`, de l'horodatage et des liens inverses. | Les dossiers des réglages et les règles de préremplissage. |

Le plugin ne crée aucune note système. Un coffre neuf ne contient que les types et les templates que l'utilisateur crée.

Les clés YAML ci-dessous sont le contrat commun à tous les appareils, quelle que soit leur langue. Le panneau, l'éditeur de disposition, l'en-tête et le pied de note affichent les propriétés système et `Enfants` sous un libellé dans la langue d'Obsidian : en français `Nom`, `Créé le`, `Enfants`, en anglais `Name`, `Created on`, `Children`. Une autre langue, ou une version d'Obsidian sans réglage de langue lisible, donne l'anglais. Le libellé suit la langue au redémarrage d'Obsidian. Changer de langue ne réécrit aucun fichier, et éditer ou enregistrer une disposition sous un libellé traduit écrit toujours la clé canonique. Les champs personnalisés gardent leur nom.

### Fiche

Une fiche est une note Markdown du dossier Flat Mind. Son frontmatter porte :

| Clé | Contenu |
| --- | --- |
| `id` | Identifiant stable en base 36 majuscule, par exemple `55`. Le plugin l'attribue à la création, supérieur aux identifiants existants et à ceux déjà attribués pendant la session : deux créations simultanées (fiche, journal, renommage) reçoivent deux valeurs distinctes, et une valeur réservée par une création échouée n'est pas redonnée. Il ne change plus ensuite. Au renommage, une note sans `id` reprend le suffixe de son nom de fichier s'il existe. `0` reste réservé aux fichiers système. |
| `Name` | Titre affiché. Le fichier s'appelle `<Name> · <id>.md`. Modifier `Name` renomme le fichier en gardant `id` et le suffixe. Obsidian met à jour les liens vers la note si le réglage *Fichiers et liens › Mettre à jour automatiquement les liens internes* est actif ; le plugin met en plus à jour le titre affiché des liens de frontmatter `[[…\|ancien titre]]`. Les liens du corps gardent leur texte. Un `Name` vide, contenant `\ / : * ? " < > \| # ^ [ ]` ou déjà pris par un autre fichier est refusé : un message s'affiche et l'ancien `Name` est rétabli, sauf si `Name` a changé de nouveau entre-temps. Plusieurs éditions pendant un renommage aboutissent à la dernière valeur valide, pour le fichier comme pour l'alias de titre. Si l'écriture échoue, un message donne le nom de fichier et le `Name` réels ; la commande *Renommer le fichier d'après Name* reprend le renommage. |
| `aliases` | Le titre courant, maintenu par le plugin pour la recherche et les liens écrits à la main. |
| `Type` | Lien vers la note de type, par exemple `"[[Citation · 52\|Citation]]"`. Absent : note sans type, que l'explorateur affiche comme les autres. |
| `Parents` | Liste de liens vers les notes parents. C'est la seule source de la hiérarchie. Absente ou vide : note sans parent. |
| `ShowAtRoot`, `HiddenInTree` | Booléens facultatifs de l'explorateur. |
| `Créé le`, `Modifié le` | Date civile locale de création (`2026-12-05`) et liste chronologique des **jours** de modification, au plus une date par jour. Le module Horodatage les écrit. La première modification observée d'un jour, des propriétés ou du corps, ajoute ce jour ; les suivantes du même jour n'écrivent rien. Une modification le jour de la création figure dans les deux champs. L'écriture de l'historique n'ajoute pas de jour. Elle attend quelques secondes après la saisie, ou se fait tout de suite quand Obsidian passe en arrière-plan, revient ou se ferme. Les entrées pas encore écrites sont gardées dans le stockage local de l'appareil : après un arrêt brutal, elles sont écrites au démarrage suivant, une seule fois. |
| Clés des champs | Une clé par champ du type, avec sa valeur. |

Règles communes :

- **Liens.** Tous les liens de frontmatter s'écrivent `"[[<nom du fichier sans .md>|<titre>]]"`. Le nom de fichier rend le lien univoque. Le titre après la barre reste lisible dans Obsidian.
- **Valeurs explicites.** La création écrit chaque clé du type. Un champ vide vaut `null`, ou `[]` pour un champ multiple ou une relation. Une clé absente compte comme vide. Le vide est distinct de `false` et de `0`.
- **Fiche incomplète.** Une fiche peut garder des champs vides ou des clés supplémentaires. Une clé qui n'est plus définie par le type reste dans la fiche : le plugin ne supprime aucune valeur.

### Note de type

Une note de type est une note du dossier Flat Mind dont le frontmatter contient `Fields`, même vide. Elle suit aussi la convention des fiches : elle a `id`, `Name`, et peut avoir des `Parents`. Une note de type peut servir de parent à ses fiches : la choisir comme parent préremplit le type.

| Clé | Contenu |
| --- | --- |
| `Fields` | Liste ordonnée des champs. L'ordre de la liste est l'ordre du panneau latéral. |
| `Layout` | Disposition facultative des fiches : `Header` (au-dessus du corps) et `Footer` (en dessous), deux listes ordonnées. Voir [Disposition](#disposition). |
| `Template` | Lien facultatif vers une note template. |
| `Extends` | Lien facultatif vers un type parent, uniquement pour partager des champs (voir [Héritage](#héritage)). |

Chaque champ de `Fields` porte :

| Clé | Contenu |
| --- | --- |
| `Key` | Clé YAML de la valeur dans les fiches. Elle reste stable quand le libellé change. Le plugin propose `<type>_<libellé>` en minuscules sans accents, par exemple `citation_auteurs`. Une même clé désigne une seule propriété dans tout le coffre, car Obsidian attribue un seul type de propriété par nom. |
| `Name` | Libellé affiché. |
| `Type` | Un des [types de champs](#types-de-champs). |
| `Multiple` | `true` pour une liste de valeurs. `false` par défaut. |
| Options du type | `text` : `Multiline` ou `URL`. `select` : `Values`, liste des choix. `relation` : `Target`, lien vers le type cible, et `Inverse` facultatif. |

**Relations et inverse.** Une relation est un champ de type `relation`. Ses valeurs sont toujours une liste de liens, limitée à un lien si `Multiple` vaut `false`. Pour un lien inverse, chacun des deux types déclare son champ, et chaque champ nomme la clé de l'autre dans `Inverse`. Le plugin met alors à jour l'autre côté à chaque ajout ou retrait. Une relation symétrique, entre deux idées liées par exemple, se nomme elle-même dans `Inverse`.

### Exemple : le type Citation et une citation

Note de type `Flat Mind/Citation · 52.md` :

```markdown
---
id: "52"
Name: Citation
aliases:
  - Citation
Parents:
  - "[[Types · 9|Types]]"
Fields:
  - Key: citation_auteurs
    Name: Auteurs
    Type: relation
    Target: "[[Personne · 4|Personne]]"
    Multiple: true
    Inverse: personne_citations
  - Key: citation_sources
    Name: Sources
    Type: relation
    Target: "[[Source · 3|Source]]"
    Multiple: true
  - Key: citation_date
    Name: Date
    Type: date
  - Key: citation_contexte
    Name: Contexte
    Type: text
    Multiline: true
Layout:
  Header:
    - citation_auteurs
    - citation_sources
  Footer:
    - Key: Enfants
      Format: list
Template: "[[Citation (template)|Citation (template)]]"
---
Une citation relie un texte à ses auteurs et aux sources où elle apparaît.
```

Le type Personne déclare le côté inverse dans ses propres `Fields` :

```yaml
  - Key: personne_citations
    Name: Citations
    Type: relation
    Target: "[[Citation · 52|Citation]]"
    Multiple: true
    Inverse: citation_auteurs
```

Template facultatif `Flat Mind/Système/Templates/Citation (template).md`. Ses valeurs de frontmatter servent de valeurs par défaut. Son corps est copié dans la nouvelle fiche, avec `{{title}}`, `{{date}}`, `{{time}}` et `{{datetime}}` remplacés :

```markdown
---
citation_contexte: null
---
> {{title}}

## Notes
```

Fiche `Flat Mind/Peu importe qu'un chat soit jaune ou noir, du moment qu'il attrape les souris · 55.md` :

```markdown
---
id: "55"
Name: Peu importe qu'un chat soit jaune ou noir, du moment qu'il attrape les souris
aliases:
  - Peu importe qu'un chat soit jaune ou noir, du moment qu'il attrape les souris
Type: "[[Citation · 52|Citation]]"
Parents:
  - "[[Citation · 52|Citation]]"
citation_auteurs:
  - "[[Mao · 56|Mao]]"
citation_sources:
  - "[[Ce cours sur la Chine devrait être obligatoire (99% ne l’ont jamais eu) · 4Z|Ce cours sur la Chine devrait être obligatoire (99% ne l’ont jamais eu)]]"
citation_date: null
citation_contexte: null
Créé le: 2026-12-06
Modifié le:
  - 2026-12-06
---
> Peu importe qu'un chat soit jaune ou noir, du moment qu'il attrape les souris

## Notes
```

La note `Mao · 56` reçoit `personne_citations: ["[[Peu importe… · 55|Peu importe…]]"]`, maintenu par le plugin. La source n'a pas d'inverse et ne change pas. L'en-tête de la fiche affiche Auteurs puis Sources ; le pied liste ses enfants, une note par ligne. Le panneau latéral affiche les quatre champs dans l'ordre de `Fields`.

Le type Citation est autonome : il n'hérite d'aucun type et n'a besoin d'aucune note système.

### Héritage

`Extends` sert seulement quand deux types partagent réellement des champs. Par exemple, si `Livre` et `Podcast` ont tous deux les champs Auteurs et Lien, un type `Source` les déclare une fois, et `Livre` comme `Podcast` portent `Extends: "[[Source · 3|Source]]"`. Les champs hérités passent avant les champs propres dans le panneau. Une fiche `Livre` a `Type: "[[Livre · …|Livre]]"`. Un type sans champ partagé n'utilise pas `Extends`.

### Disposition

La disposition d'un type répartit ses éléments en trois zones. **En-tête** s'affiche au-dessus du corps de chaque fiche, **Pied de note** en dessous, et **Masqué** regroupe le reste. Les deux zones affichées s'écrivent dans `Layout` ; un élément absent des deux est masqué, mais il reste dans le panneau latéral.

```yaml
Layout:
  Header:
    - Type
    - Parents
    - sources_nature
  Footer:
    - Key: sources_auteurs
      Format: list
    - Key: Enfants
      Format: list
```

- **Éléments.** Les clés des champs du type, relations et relations inverses comprises (par exemple `personnes_oeuvres`, Œuvres sur Personnes). S'y ajoutent les clés de base `Name`, `Type`, `Parents`, `Créé le`, `Modifié le` et la propriété dérivée `Enfants`, c'est-à-dire les notes dont `Parents` cite la fiche.
- **Format.** Un élément à plusieurs valeurs (liste, relation, `Parents`, `Enfants`) s'affiche en ligne par défaut, ou une valeur par ligne avec `Format: list`. Une clé seule vaut `Format: inline`.
- **Dans la note.** L'en-tête et le pied s'affichent en lecture comme en aperçu en direct. L'en-tête montre une propriété par ligne, dans l'ordre du type, même sur un écran large ; un libellé long passe à la ligne sans déborder. Le pied garde ses rangées. Le format d'une propriété à plusieurs valeurs (en ligne ou une par ligne) ne joue qu'à l'intérieur de la propriété. Les valeurs éditables se modifient dans leur ligne avec le même contrôle que dans le panneau. `Type`, `Enfants`, `Créé le` et `Modifié le` (dernière date) restent en lecture seule. `Enfants` est recalculé à l'affichage depuis `Parents` et n'écrit rien, ni dans le frontmatter ni dans le corps. Placer une relation dans une zone ne change ni ses valeurs ni sa synchronisation.
- **Éditeur.** La commande *Disposition des fiches du type…* et le bouton **Disposition des fiches** de la définition du type ouvrent l'éditeur. Il présente les trois zones ; on glisse un élément pour le réordonner dans sa zone ou le changer de zone. Un menu sur chaque élément fait la même chose sans glisser-déposer. Un bouton bascule le format en ligne ou en liste. **Enregistrer** écrit `Layout` dans la note de type.
- **Héritage.** Un type sans `Layout` reprend la disposition de son type parent le plus proche. L'enregistrer depuis le sous-type lui crée sa propre disposition.
- **Erreurs.** Une clé inconnue ou placée deux fois est ignorée et signalée sur le type, comme un `Layout` à l'ancien format.

## Dossier Flat Mind

Flat Mind ne lit et ne modifie que les fichiers d’un seul dossier du coffre, `Flat Mind` par défaut, et de ses sous-dossiers. Ce dossier regroupe les fiches, les notes de type, les templates et le journal. Les fiches et les types peuvent y rester à plat. Le journal et les templates occupent des sous-dossiers. Les autres dossiers des réglages sont relatifs à ce dossier. Un fichier situé ailleurs, par exemple `AGENTS.md` ou un dossier d’outils, reste un fichier Obsidian ordinaire et n’apparaît dans aucune vue de Flat Mind. Un lien vers un tel fichier n’est pas résolu par Flat Mind et apparaît comme parent introuvable.

Le réglage **Dossier Flat Mind** s'applique seulement à la validation : **Valider** n'accepte qu'un dossier existant du coffre, puis relance les modules. Saisir, vider le champ ou **Annuler** garde le dernier dossier validé. Au renommage d'une fiche, Obsidian met à jour le chemin des liens dans tout le coffre ; Flat Mind ne réécrit le texte affiché `[[…|titre]]` que dans les fichiers de ce dossier.

Le plugin ne migre et ne déplace aucun fichier existant. Pour reprendre un coffre existant :

1. Créer le dossier `Flat Mind`, ou choisir un autre dossier dans **Paramètres → Flat Mind → Dossier Flat Mind**.
2. Dans l’explorateur de fichiers d’Obsidian, y déplacer les fiches et les notes de type. Déplacer aussi les templates, dans le sous-dossier réglé (`Système/Templates` par défaut), et le dossier du journal (`☀️ Journal`). Laisser dehors les fichiers techniques.
3. Garder activée l’option Obsidian de mise à jour automatique des liens internes pendant le déplacement. Vérifier ensuite que les liens de `Parents` pointent toujours vers leurs notes. L’explorateur signale un parent introuvable par un avertissement.

## Modules activables

| Module | Comportement attendu |
| --- | --- |
| Explorateur | Affiche une arborescence à partir de `Parents`. La même note apparaît sous chacun de ses parents. La déposer sous un autre parent ajoute un lien à `Parents` et conserve les liens existants. L’explorateur fonctionne aussi avec des notes sans type. `ShowAtRoot: true` affiche aussi la note à la racine. `HiddenInTree: true` masque la note dans toutes ses occurrences, même si elle porte `ShowAtRoot`. Ses enfants restent sous leurs autres parents visibles, ou à la racine s’ils n’en ont pas. Le menu contextuel masque ou réaffiche une note. La barre d’outils affiche temporairement les notes masquées. Les dossiers physiques ont un pictogramme de dossier ; cliquer sur un dossier le plie ou le déplie sans modifier `Parents`. Les notes sans parent visible rangées dans un sous-dossier sont regroupées sous ce dossier. Le titre d’une note l’ouvre, et son chevron affiche ses enfants. L’info-bulle donne le chemin de la note. Le dossier s’affiche aussi à côté du titre quand deux notes voisines portent le même titre. Le champ **Filtrer par titre ou alias** remplace l’arbre par la liste des notes dont le titre, le nom de fichier ou un alias contient le texte (sans tenir compte des accents). Chaque note n’y figure qu’une fois, avec son chemin et son nombre de parents. Les notes masquées n’y apparaissent que si leur affichage est demandé. Échap ou la croix efface le filtre et rend l’arbre. Les sélecteurs de note et de relation cherchent aussi dans les alias. |
| Types et relations | Un type est enregistré par note. Un dossier ou un parent peut le préremplir à la création. Il reste stable après un déplacement ou un reclassement. Un type peut hériter des champs d’un autre type et utiliser un template. Si le template effectif est introuvable, la fenêtre de création le signale avant de créer, avec la référence et le type qui la déclare (hérité ou non) ; la fiche est alors créée avec ses champs, sans le contenu du template. Les fiches incomplètes sont permises. L’onglet **Types** (icône du ruban, commande *Ouvrir l’onglet des types*) liste tous les types du coffre, même avec l’explorateur désactivé. Chaque type y affiche son nom, le type qu’il étend et son nombre de fiches (notes dont `Type` le désigne) ; un problème de définition (type parent absent, cycle) y est signalé. Un clic sur le nom ouvre la définition. L’icône **+** de la barre crée un type. Chaque ligne porte une icône **Nouvelle fiche**, utilisable même repliée, qui ouvre la création avec ce type présélectionné ; le clic droit propose les mêmes actions. Déplié, un type liste ses fiches. Les types système d’identifiant `0` (`File · 0`, `Type · 0`) n’ont pas de ligne, mais restent utilisables dans `Extends` ; un type utilisateur du même nom reste listé. |
| Présentation | Le panneau latéral propose l’ensemble des propriétés à la consultation et à l’édition. L’en-tête et le pied de la note affichent les éléments placés et ordonnés dans la disposition du type. Ce module s’appuie sur les types. |
| Journal | Fonctionne sans l’explorateur ni les fiches documentaires. Les notes de jour, semaine, mois et année occupent un seul sous-dossier du dossier Flat Mind (`☀️ Journal` par défaut), à plat, avec une note parente facultative choisie dans les réglages. Chaque type de période peut avoir son propre template. |

### Types de champs

| Type | Valeur dans le frontmatter | Édition dans la fiche |
| --- | --- | --- |
| `bool` | `true` ou `false` | Case à cocher avec action pour vider le champ. |
| `number` | Nombre YAML entier ou décimal, par exemple `3.5` | Saisie numérique. La virgule locale est acceptée dans l'interface et le nombre reste numérique dans le fichier. |
| `text` | Chaîne YAML | Saisie courte par défaut. Options `Multiline: true` pour du texte plus long et `URL: true` pour un lien externe validé. |
| `date` | Jour civil `2026-12-05` | Calendrier. |
| `datetime` | Date et heure locales `2026-12-05T09:30:00` pour une saisie manuelle | Calendrier et champ horaire associés. |
| `time` | Heure seule, en texte YAML comme `"09:30"` | Champ horaire au format 24 heures. |
| `select` | Valeur parmi les options du type, ou liste YAML en mode multiple | Menu de sélection. En mode multiple, ajout et retrait des choix directement dans la ligne. |
| `relation` | Liste YAML de wikiliens cités vers des notes | Recherche parmi les notes du type cible et ajout ou retrait des liens dans la ligne. |

`date`, `datetime` et `time` sont trois types de données. Leurs contrôles de calendrier et d'heure sont réutilisables. Les formats de `date` et de `datetime` manuel suivent les [propriétés Obsidian](https://obsidian.md/help/properties). `Créé le` et les entrées de `Modifié le` enregistrent la date civile locale seule, par exemple `2026-12-05`. Une modification à 23:59 et la suivante à 00:01 portent deux dates différentes. Ces deux propriétés sont en lecture seule et n'affichent que des dates, dans le panneau comme dans l'en-tête de la note. Chaque date ouvre la note de journal de ce jour quand elle existe, retrouvée par sa période (`Période: Jour`, `Début`) même si son titre a changé, et que le module Journal soit actif ou non. Sans note, la date reste en texte ; avec le Journal actif, un bouton **Ouvrir ou créer le journal du …** crée la journée par le parcours habituel. L'affichage ne crée jamais de note. Les anciens historiques à plusieurs entrées par jour s'affichent une fois par jour ; la commande **Normaliser l'historique des modifications (une date par jour)** les réécrit (une date par jour, dans l'ordre) après confirmation. Elle ne touche que `Modifié le`, conserve les valeurs illisibles en les signalant, et ne change plus rien une fois l'historique normal. Les champs `date`, `datetime` et `time` des types gardent leur propre format.

La cardinalité est une option du champ. Prévoir des listes de texte libre et de `datetime`, ainsi que les sélections et relations multiples, sous forme de listes YAML. `Modifié le` est une liste de dates. Laisser `tags` et `aliases` dans leur format natif Obsidian.

Une relation plusieurs-à-plusieurs peut relier une citation à plusieurs personnes et plusieurs sources. Si l'inverse est activé, chaque ajout ou retrait met aussi à jour le lien inverse dans le frontmatter de chaque note liée. Cela vaut pour un ajout ou un retrait depuis le panneau comme pour une édition des propriétés ou du YAML. Sans inverse, rien n'est écrit sur la cible. Le panneau ne propose que les notes du type cible ou de ses sous-types. Un lien déjà présent n'est pas ajouté une seconde fois. Chaque liste de cibles se termine par un bouton **+** (« Ajouter ou créer : <relation> »), même vide, dans le panneau comme dans l'en-tête et le pied de note, au format liste ou en ligne, pour une relation directe comme pour son inverse. Il ouvre le sélecteur. Sans recherche, la première ligne **Créer une fiche…** ouvre directement la création, avec le titre à saisir. Dès que la recherche n'est pas vide, le sélecteur propose aussi, après les résultats, **Créer « texte saisi »…**. Ces entrées ouvrent la modale de création habituelle avec ce titre et le type cible présélectionné ; le menu des types ne propose que le type cible et ses sous-types. La fiche créée est ajoutée à la relation d'origine selon les mêmes règles (cardinalité, inverse), sans quitter la fiche en cours. Annuler ou un échec de création ne change pas la relation. Le parcours est le même depuis le panneau, l'en-tête et le pied de note. Une fiche créée depuis un template qui préremplit une relation reçoit aussi ses inverses. Changer `Type` retire les inverses des relations de l'ancien type et écrit ceux du nouveau ; les valeurs déjà saisies restent dans la note, parmi les autres propriétés si elles ne sont plus typées. Un inverse n'est écrit que si le type de la cible porte ce champ. Quand l'inverse n'accepte qu'une valeur et en contient déjà une, une fenêtre montre le conflit avant toute écriture : **Remplacer** écrit le nouveau lien et retire la cible de la relation de l'ancienne fiche ; **Annuler** retire le lien qui vient d'être ajouté, sans toucher aux autres fiches. Une cible introuvable ou un échec d'écriture de l'inverse s'affiche dans un message. La commande **Réparer les relations inverses** écrit alors chaque inverse manquant dont le sens est sans ambiguïté, sans rien supprimer. Elle signale les conflits de cardinalité et les inverses orphelins (une valeur d'un champ inverse sans le lien direct correspondant), avec les fiches concernées.

**Suppression d'une note.** La commande *Supprimer la note active…* et l'entrée **Supprimer la note…** de l'explorateur Flat Mind ouvrent une confirmation en quatre groupes. *Arborescence* : les parents sous lesquels la note disparaîtra, les enfants qui perdent leur dernier parent (ils passent à la racine) et ceux qui restent sous d'autres parents. *Liens retirés* : pour chaque fiche qui la cite, les champs d'où le lien sera retiré (`Parents`, relations directes, inverses ou symétriques). *Références signalées*, laissées telles quelles : pour un type, ses fiches (`Type`), ses sous-types (`Extends`) et les relations qui le ciblent (`Target`) ; l'usage comme `Template` d'un type ou comme template de période du journal ; les règles de dossier et le type des captures web. *Liens dans le corps des notes* : liens et transclusions, laissés tels quels. Chaque valeur est résolue par chemin : un template ou un type homonyme dans un autre dossier n'est pas compté. **Annuler** ne change rien ; **Supprimer** met la note à la corbeille. Après une suppression réussie, y compris depuis l'explorateur natif d'Obsidian, les fiches du périmètre perdent seulement les valeurs qui visaient cette note dans `Parents` et dans leurs champs relation. Les autres cibles, les autres propriétés et le corps restent tels quels. Flat Mind tient pour cela un index des liens résolus tant que leur cible existe : un lien avec alias est reconnu, et une note homonyme dans un autre dossier garde les siens. Une suppression annulée ou échouée ne retire rien. Si l'écriture d'une fiche échoue, elle est signalée ; la commande *Relancer le nettoyage des liens vers les notes supprimées* ne retire alors que les valeurs qui ne mènent toujours à aucune note. Les nettoyages en attente sont enregistrés dans `data.json` avec les réglages : ils survivent à un redémarrage d'Obsidian, et un message les rappelle au démarrage. La relance écarte ceux qui ont abouti ou dont la fiche n'existe plus. Elle n'écrit que dans le dossier Flat Mind actif ; une fiche sortie du périmètre reste en attente et est signalée.

Dans le panneau, la définition d'un type sépare ses **Champs** et ses **Relations**. Chaque relation indique son libellé, le type cible, la cardinalité (« plusieurs » ou « une seule ») et son inverse : le libellé et la clé du champ en retour, « symétrique » quand la relation vise son propre type et sa propre clé, ou « sans inverse ». Un champ hérité indique son type d'origine.

### Édition des valeurs et définition des champs

- **Valeurs dans la fiche.** L'édition se fait directement dans la ligne, depuis le panneau latéral ou l'en-tête et le pied de la note pour les champs qui y figurent. Le même champ utilise le même contrôle sur les deux surfaces. Un calendrier ou un menu peut s'ouvrir à côté du champ. En cas de saisie invalide, afficher l'erreur près du champ et garder la valeur enregistrée. Un champ vide est distinct de `false` et de `0`.
- **Panneau latéral.** Chaque propriété est une ligne de liste : sa valeur en lecture, puis, au clic, un contrôle adapté au champ (texte, nombre, date, heure, oui/non, choix, cases pour les choix multiples, une ligne par valeur pour une liste). **Entrée** ou ✓ enregistre, **Échap** ou ✕ rend la valeur enregistrée. Une saisie refusée par la définition du champ (nombre, URL, choix hors liste…) s'affiche en erreur dans la ligne et rien n'est écrit. Seule la clé modifiée change ; le reste du frontmatter est conservé. Un champ vidé reste dans la fiche à `null`. Les relations s'éditent dans leur ligne par étiquettes : ajout d'une cible et retrait. Les propriétés hors type s'éditent selon la forme de leur valeur. Glisser une ligne du type par sa poignée change l'ordre de `Fields` sur le type qui définit le champ ; l'ordre vaut pour toutes les fiches du type. Un champ hérité se réordonne parmi les champs de son type d'origine, pas parmi ceux du sous-type.
- **Définition dans une fenêtre modale.** Dans le panneau, la définition d'un type propose **Ajouter un champ** et **Ajouter une relation** ; un clic sur une ligne de **Champs** ou de **Relations** ouvre la même modale sur la définition existante. Les commandes *Ajouter un champ au type actif* et *Ajouter une relation au type actif* l'ouvrent aussi. La modale propose le libellé, la clé YAML, le type et les réglages de ce type : plusieurs lignes et URL pour un texte, choix autorisés pour une sélection, type cible et inverse pour une relation, plusieurs valeurs pour tous. Pour une relation, l'inverse peut être absent, un champ existant du type cible, un nouveau champ créé sur le type cible, ou la relation elle-même quand elle vise son propre type (symétrique). La clé est proposée d'après le libellé, modifiable à la création et unique parmi les champs du type, de ses parents et de ses sous-types. Ensuite, elle reste stable quand le libellé change. Un champ hérité indique son type d'origine, et sa modale s'ouvre sur ce type. **Enregistrer** écrit la définition du type ; **Annuler** ne change rien. Un changement qui rend illisibles des valeurs déjà saisies (choix retiré, type changé, liste devenue simple) est signalé avec les fiches concernées. Un second clic, sur **Enregistrer quand même**, confirme le changement ; les valeurs restent alors dans les fiches et y sont signalées. Retirer l'inverse d'une relation retire aussi l'inverse du champ en retour, qui reste une relation sans inverse. La modale d'une définition propre au type propose aussi **Supprimer** : après une confirmation qui nomme le champ ou la relation, la définition quitte `Fields` ; les valeurs et liens déjà saisis restent dans les fiches, et le champ en retour d'une relation devient une relation sans inverse. Ouverte depuis un sous-type, la modale d'un champ hérité ne propose pas la suppression, qui se fait depuis le type d'origine.

### Journal

Titres de référence `2026-12-05` pour un jour, `2026-W49` pour une semaine ISO, `2026-12` pour un mois et `2026` pour une année. Le frontmatter enregistre le type et les dates de la période. Le raccourci **Aujourd’hui** ouvre la note du jour ou la crée depuis son template. **Précédent** et **Suivant** visent exactement le jour ou la semaine voisine et créent la note si elle manque. Une même période ouvre toujours la même note. Dans une note de mois ou d’année, les jours existants sont regroupés sous **Jours (N)**, replié par défaut : la liste ne repousse pas le contenu de la note. Un clic, Entrée ou Espace la déplie ; elle reste dépliée pour cette note jusqu’à ce qu’on la replie. La navigation, les périodes englobantes et les semaines ou mois restent toujours visibles.

Deux réglages rattachent le journal au coffre, sans déplacer aucune note :

- **Dossier du journal** : chemin relatif au dossier Flat Mind (par défaut `☀️ Journal`). **Choisir…** liste les dossiers existants du périmètre. La description indique si le dossier existe déjà ou s’il sera créé à la première note de période. Pour reprendre un journal existant, choisir son dossier, par exemple `☀️ Journal`.
- **Note parente du journal** : **Choisir…** ouvre le sélecteur de notes (titre, nom de fichier ou alias ; le chemin distingue les homonymes). Les nouvelles notes de période reçoivent ce lien `Parents`. Le choix est enregistré par l’`id` de la note : il reste valable après un renommage ou un déplacement. **Retirer** l’efface. Sans parent, le journal fonctionne et les notes de période n’ont pas de `Parents`. Quand une seule note porte le nom du dossier, un bouton propose de la choisir ; rien n’est jamais choisi d’office.

### Sur téléphone et tablette

Le même build fonctionne sur Android et iOS (`isDesktopOnly: false`). Le code n'utilise aucune API Node ni Electron, et un test le vérifie. Toutes les actions passent par un tap :

- **Explorateur.** Chaque ligne porte un bouton **⋯**. Il ouvre le même menu que le clic droit : ajouter ou retirer un parent, nouvelle note enfant, masquer, supprimer. Le menu d'un dossier propose la création d'une fiche. Un tap sur le chevron déplie la note, un tap sur le titre l'ouvre. iOS ne déclenche pas de clic droit par appui long, d'où ce bouton.
- **Panneau des propriétés.** Un tap sur la poignée d'un champ propose **Monter** ou **Descendre**, ce qui réordonne `Fields` comme le glisser-déposer. Sur un écran étroit, chaque libellé passe au-dessus de sa valeur.
- **Disposition des fiches.** Chaque élément a des boutons **Monter** et **Descendre** dans sa zone. Sa colonne indique sa zone. Toucher son nom (ou Entrée, Espace, clic droit) ouvre ses actions : déplacer vers l'une des deux autres zones, monter, descendre. Après un déplacement, le focus suit l'élément.
- **Journal.** La barre de la note de période et les commandes **Aujourd'hui**, **Précédent** et **Suivant** suffisent. Ces commandes peuvent être ajoutées à la barre d'outils mobile d'Obsidian.
- **Pied de note.** Il reste au-dessus de la barre de navigation flottante d'Obsidian mobile : le plugin mesure la hauteur qu'elle recouvre en bas de l'écran (zone de sécurité comprise) et la réserve sous le pied, même sur une fiche trop courte pour défiler.

Installation sur l'appareil : copier `main.js`, `manifest.json` et `styles.css` dans `<coffre>/.obsidian/plugins/flat-mind/`. Avec Obsidian Sync, activer la synchronisation des modules complémentaires installés suffit. Le frontmatter et les réglages (`data.json`) ont le même format partout.

### Au clavier

Toutes les actions des vues Flat Mind se font aussi au clavier. Tab parcourt les contrôles, qui portent un nom lu par les lecteurs d'écran ; le focus reste visible.

- **Boutons** (ajout de cible, retrait ×, barre de l'explorateur, flèches du journal, poignée de champ) : Entrée ou Espace.
- **Liens** (cible d'une relation, fiche d'un type, périodes du journal) : Entrée.
- **Valeur d'un champ** : Entrée ouvre l'édition, Entrée l'enregistre, Échap l'annule. Le focus revient ensuite sur la valeur. Après le choix d'une cible, le focus revient sur le bouton d'ajout.
- **Arbre de l'explorateur** : un seul arrêt de Tab, sur la ligne courante. Les flèches s'y déplacent, Entrée ouvre la note, la touche Menu ou Maj+F10 ouvre le menu de la ligne.

## Reprise du coffre existant

La convention ci-dessus vaut pour toute note créée ou modifiée par le plugin. Le coffre existant suit un format plus ancien. Sa reprise est une intervention ponctuelle, sur une copie d'abord, suivie dans **TASK-17**. Aucun code de compatibilité n'est conservé dans le plugin.

Les définitions de champs et de relations sont reprises par un script ponctuel (**TASK-25**), appliqué au coffre le 2026-12-06 :

```bash
node scripts/migrate-legacy-types.mjs "<coffre>/Flat Mind"           # à blanc : rapport seulement
node scripts/migrate-legacy-types.mjs "<copie>/Flat Mind" --write    # écrit, sur une copie d'abord
```

Le script ne touche qu'à `Fields`, `Relations`, `FieldOrder` et aux jetons de `Layout` des notes de type, et aux valeurs de relation écrites en nom simple dans les fiches. Il est rejouable : sur un coffre déjà repris, il ne change rien. Son rapport liste les valeurs de relation encore non résolues et les inverses absents.

| Ancien élément | Traitement à la reprise |
| --- | --- |
| `Parent: "[[Home]]"`, `Nom`, `Concepts: []` | Supprimés une fois vérifié que `Parents` et `Name` portent l'information. Le plugin ne les lit pas. |
| `Children`, `DerivedRelations` | Supprimés. Les enfants se déduisent de `Parents` ; les inverses sont des champs déclarés. |
| `Options` des champs (`Values`, `Multiple`…) | Fait (TASK-25) : les réglages passent au premier niveau du champ, par exemple `Values`. |
| `Relations` avec `Left`, `Right`, `Mode`, `Authority` | Fait (TASK-25) : chaque extrémité devient un champ `relation` du type qui la porte, avec la même clé de valeur, `Target`, `Multiple` pour la cardinalité `many` et `Inverse` quand l'autre extrémité a une clé. Une relation `symmetric` est son propre inverse. Les valeurs des fiches gardent leur clé. |
| Valeurs de relation en nom simple, par exemple `- Mao` | Fait (TASK-25) : converties en lien `"[[Mao · 56\|Mao]]"` quand une seule note du type cible porte ce nom. `Dr K` sur `HealthyGamerGG · 3W` a été relié à la main à `Alok Kanojia · 4Q`. |
| `id` des champs, `FieldOrder` | Fait (TASK-25) : remplacés par l'ordre de `Fields`. |
| `Layout` à l'ancien format (`Version`, `Header`, `Footer`, blocs `{ id, Kind, Token, Format }`) | Fait (TASK-10) : `node scripts/migrate-layout.mjs "<coffre>/Flat Mind" [--write]` réécrit le `Layout` des notes de type. Ordre, zone et format sont gardés ; `base:Name`, `base:Type`, `base:Parents`, `base:Children` deviennent `Name`, `Type`, `Parents`, `Enfants`, et les jetons de champs sont déjà des clés (TASK-25). Une liste `Header` de la version précédente du plugin devient `Layout.Header`. Les notes qui ne sont pas des types gardent leur ancien `Layout`, signalé dans le rapport : la disposition se règle par type. Rejouable. Le plugin ne lit pas l'ancien format : il le signale sur le type. |
| `TypeName`, `DefaultParents` | Le nom du type devient le `Name` de sa note. Le préremplissage passe par les parents et les règles de dossier. |
| Notes système `System · 0`, `Type · 0`, `File · 0` et `Type: "[[Type · 0]]"`, `Extends: "[[File · 0]]"` | Retirées après reprise. Une note de type se reconnaît à `Fields`. |
| Notes sans suffixe d'identifiant et liens vers un fichier absent, par exemple `[[Philippe Silberzahn · 42]]` | Renommées au format `<titre> · <id>.md`, ou liens corrigés. |
| `Créé le`, `Modifié le` en heure locale à la minute (`2026-12-06T11:55`), écrits avant TASK-11 | Fait (TASK-11), en instants UTC ; remplacé par la reprise TASK-27 ci-dessous, qui ramène aussi ces valeurs à leur jour. Une fiche gérée sans `Créé le` le reçoit à sa prochaine modification, depuis la date de création du fichier ; une valeur seule de `Modifié le` devient une liste. |
| `Créé le`, `Modifié le` en instants UTC (`2026-12-05T23:30:00Z`, TASK-11) ou en heure locale | Fait (TASK-27) : ramenés au jour civil par `node scripts/migrate-timestamps.mjs "<coffre>/Flat Mind" [--write] [--tz Europe/Paris]`. Un instant UTC prend le jour du fuseau local (`2026-12-06` à Paris pour l'exemple) ; une date-heure locale garde son jour. Ordre et nombre d'entrées inchangés, autres données intactes. Rejouable. |
| Anciennes notes de jour `☀️ Journal/<année>/<année-mois>/<date>.md`, sans `Période` | Fait (TASK-14) : `node scripts/migrate-journal.mjs "<coffre>/Flat Mind" ["☀️ Journal"] [--write]`. Une note du dossier du journal sans `Période`, dont le `Name` (ou, sans `Name`, le titre du fichier) est une date `AAAA-MM-JJ`, reçoit `Période: Jour`, `Début` et `Fin`. Elle est ramenée à la racine du dossier du journal sous le même nom, donc ses liens restent valides ; son corps et ses autres propriétés sont conservés. Une date revendiquée par deux notes, ou un nom déjà pris à la racine, est signalé et laissé tel quel. Rejouable. Dans le coffre, une seule note était concernée : `2026-03-13 · D`. |

## Décisions prises

- **Préremplissage du type à la création.** Le premier parent, dans l'ordre de `Parents`, qui est lui-même une note de type l'emporte : créer un enfant de `Idées` propose Idée. Un parent ordinaire ne propose rien. À défaut, la règle de dossier la plus précise s'applique ; elle couvre les sous-dossiers. Le dossier est celui d'où part la création : menu *Nouvelle fiche Flat Mind ici…* d'un dossier dans l'explorateur de fichiers, menu *Nouvelle fiche dans ce dossier…* d'un dossier dans l'explorateur Flat Mind, sinon le dossier des nouvelles fiches des réglages. La fenêtre de création affiche la raison de la proposition, et le type reste modifiable avant de créer. Une fois écrit, `Type` ne dépend plus ni du dossier ni des parents.
- **Le type comme parent par défaut.** Une fiche créée depuis l'onglet Types, ou dont le type est choisi dans la fenêtre de création, a pour parent par défaut la note de son type : `Nouvelle fiche « Sources »` la range sous Sources. Ce parent apparaît dans la fenêtre et se retire d'un toucher. Il suit un changement de type tant que les parents n'ont pas été modifiés à la main. Des parents fournis par le contexte (fiche enfant, explorateur) sont gardés tels quels.
- **Notes de semaine, de mois et d'année.** Un bandeau en tête de note, calculé à l'affichage, donne la navigation vers la période précédente et suivante, les périodes englobantes et les sous-périodes : les jours d'une semaine, les semaines d'un mois (celles dont le jeudi tombe dans le mois), les mois d'une année. Un mois ou une année liste aussi ses jours qui ont une note. Une période sans note apparaît en lien « à créer ». Aucun extrait de section n'est repris, et rien n'est écrit dans le fichier. Le bilan est rédigé par l'utilisateur, à partir du template du type de période.
- **Anciens chemins du journal et horodatages.** Reprise manuelle, sans code de compatibilité dans le plugin (TASK-14 et TASK-17).
- **Alias.** Un renommage remplace l'ancien titre par le nouveau, à la même place dans `aliases`. L'ancien titre n'est pas conservé ; les alias ajoutés à la main restent.

## Développement

Prérequis : Node.js 20 ou plus récent.

```bash
npm install          # dépendances
npm run build        # vérification TypeScript puis main.js
npm test             # tests (runtime Obsidian simulé en mémoire)
npm run dev          # reconstruction continue de main.js
npm run deploy       # build puis copie de main.js, manifest.json et styles.css dans le coffre de test
npm run check        # validation standard : types, tests, compilation
npm run package      # build de test versionné depuis une révision (voir plus bas)
```

Les tests n'ont pas besoin du coffre personnel. Les régressions tournent sur des données versionnées : les jeux de notes des tests et le coffre d'exemple `tests/vault-sample` (dossier Flat Mind, types hérités, relations inverses et symétriques, plusieurs parents, journal, templates, note hors périmètre). Les tests marqués « coffre réel » s'ajoutent quand le coffre indiqué par `FLAT_MIND_VAULT` existe ; sinon ils sont ignorés.

`npm run deploy` copie vers le dossier indiqué par la variable `FLAT_MIND_PLUGIN_DIR`, ou à défaut par `pluginDir` dans `deploy.local.json` (non versionné) :

```json
{ "pluginDir": "C:/chemin/du/coffre/.obsidian/plugins/flat-mind" }
```

### Build de test versionné

Chaque essai sur un appareil doit pouvoir dire exactement quel build est installé.

1. `npm ci` : dépendances exactes de `package-lock.json`.
2. `npm run package -- <révision>` (un commit, une branche ou un tag ; `HEAD` par défaut). Le script extrait la révision dans un worktree temporaire, sans les modifications locales, puis lance la validation standard (types, tests, compilation). Il écrit `release/flat-mind-<version>-<révision>/` avec `main.js`, `manifest.json`, `styles.css` et `BUILD.json` (révision complète, date du commit, empreintes SHA-256).
3. Relancé sur la même révision avec les mêmes dépendances, le script redonne des fichiers identiques : il suffit de comparer les empreintes de `BUILD.json`. Le build n'inscrit que la date du commit, pas l'heure de construction. `.gitattributes` impose des fins de ligne LF à toute extraction.

Le build porte son identité : version du manifeste, révision et date. On la lit dans **Paramètres → Flat Mind → Build**, avec la commande *Flat Mind : Afficher la version du build* (utile sur téléphone), ou dans la console au chargement (`Flat Mind 0.1.0 · <révision> (<date>)`). La mention « modifié » signale un build fait depuis un arbre de travail avec des changements non validés (`npm run build`) : à éviter pour une recette.

### Installer ou mettre à jour un build de test

Le même ensemble de trois fichiers sert partout : `main.js`, `manifest.json`, `styles.css`. Il va dans `<coffre>/.obsidian/plugins/flat-mind/`. Le dossier `.obsidian` est caché sur la plupart des systèmes.

- **Ordinateur** : `node scripts/deploy.mjs release/flat-mind-<version>-<révision>` copie les trois fichiers vers le dossier défini par `FLAT_MIND_PLUGIN_DIR` ou `deploy.local.json`. On peut aussi les copier à la main.
- **Android** : copier les trois fichiers dans `<coffre>/.obsidian/plugins/flat-mind/` avec un gestionnaire de fichiers qui affiche les dossiers cachés, par câble USB ou depuis un stockage partagé. Le coffre se trouve souvent dans `Documents/` ou à l'emplacement choisi à sa création.
- **iOS / iPadOS** : avec l'app Fichiers, ouvrir *Sur mon iPhone → Obsidian → <coffre>* (ou le dossier iCloud du coffre), afficher les dossiers cachés si besoin, et copier les trois fichiers dans `.obsidian/plugins/flat-mind/`, par AirDrop ou depuis iCloud Drive.
- **Avec Obsidian Sync** : activer *Modules complémentaires installés* et *Paramètres des modules* dans les réglages de synchronisation de chaque appareil. Le build installé sur l'ordinateur arrive alors sur les autres appareils. Attendre la fin de la synchronisation avant l'essai.

Mise à jour : remplacer les trois fichiers, puis désactiver et réactiver Flat Mind dans **Modules complémentaires**, ou redémarrer Obsidian (le forcer à quitter sur mobile). `data.json`, qui contient les réglages, reste en place. Vérifier ensuite dans **Paramètres → Flat Mind → Build** que la révision affichée est celle de `BUILD.json`, et la noter dans le compte rendu d'essai.

### Publier une release

Une release publie la révision qui a passé la recette, et seulement elle.

1. Construire la révision avec `npm run package -- <révision>`, l'installer sur chaque appareil de recette et faire la recette (TASK-31, TASK-37, TASK-47).
2. Compléter `docs/releases/<version>.md` : révision, résultats vérifiés sur ordinateur, Android et iOS, limites, canaux de distribution. Retirer toutes les mentions « À COMPLÉTER ».
3. `node scripts/release.mjs release/flat-mind-<version>-<révision>`. Le script vérifie les empreintes de `BUILD.json`, le manifeste (identique à celui de la révision, version au format x.y.z), `versions.json` (version → `minAppVersion`), le tag éventuel (il doit désigner cette révision) et les notes de version. Il rassemble ensuite les fichiers dans `release/publish-<version>/` et affiche les commandes de tag et de publication. Il ne publie rien. `--draft` permet d'essayer la procédure avec des notes encore incomplètes.
4. Après accord : créer et envoyer le tag (nom = version du manifeste, sans « v »), puis créer la release GitHub avec `NOTES.md` et les fichiers joints `main.js`, `manifest.json`, `styles.css` et `BUILD.json`.
5. Réinstaller à partir des fichiers téléchargés depuis la release sur un coffre de test, et vérifier la révision dans **Paramètres → Flat Mind → Build**.

Pour une version suivante : changer `version` dans `manifest.json` et `package.json`, ajouter la ligne `"<version>": "<minAppVersion>"` à `versions.json`, puis écrire `docs/releases/<version>.md`.

### Mesurer la réactivité sur un appareil

Sur le build de recette, dans le coffre à mesurer :

1. Lancer la commande *Flat Mind : Mesures de réactivité : démarrer ou arrêter*.
2. Faire les parcours mesurés, plusieurs fois chacun : ouvrir l'explorateur, déplier quelques notes, ouvrir un sélecteur de relation (**+** d'une relation) et y chercher un titre ou un alias, modifier une valeur dans un bandeau ou le panneau.
3. Lancer *Mesures de réactivité : afficher le rapport*, puis **Copier**. Le rapport donne le build, l'appareil, la version d'Obsidian, le nombre de fiches et de types, puis, pour chaque mesure, le nombre de passages, la médiane et le maximum en millisecondes.

Les mesures « calcul » couvrent le temps du code Flat Mind. Les mesures « affiché » vont jusqu'à l'image suivante, mise en page comprise : c'est le délai visible. Les mesures restent en mémoire pour la session ; rien n'est écrit dans le coffre ni dans les réglages.

### Vérifier le chargement dans un coffre de test

1. Lancer `npm run deploy` (ou copier `main.js`, `manifest.json` et `styles.css` dans `<coffre>/.obsidian/plugins/flat-mind/`).
2. Dans Obsidian : **Paramètres → Modules complémentaires**, désactiver le mode restreint si besoin, puis actualiser la liste et activer **Flat Mind**.
3. Ouvrir la palette de commandes et taper « Flat Mind » : les commandes des modules actifs apparaissent (« Ouvrir l'explorateur », « Journal : aujourd'hui »…).
4. **Paramètres → Flat Mind** : chaque module a un interrupteur. Désactiver un module retire immédiatement ses commandes, ses vues, son icône du ruban et ses abonnements ; le réactiver les rétablit sans redémarrer Obsidian. Présentation nécessite Types et relations.
