# Agent de synthèse et de posts LinkedIn

Deux fois par semaine, cet agent fait la synthèse de l'actualité de l'IA et propose trois brouillons de posts LinkedIn, relus par un correcteur de français. Il analyse aussi les performances des posts déjà publiés pour en tirer des règles d'écriture. **Il ne publie jamais rien seul** : tout arrive dans Trello pour être relu.

*A twice-weekly agent: AI news digest, three LinkedIn drafts in French with a dedicated proofreading pass, and a performance review of past posts that feeds writing rules back to the drafting agents. Never publishes on its own.*

Extrait de mon outil personnel de production de contenu. Cette version ne garde que le fonctionnement : ma voix, mes statistiques et mes identifiants n'y sont pas.

## Ce qu'il fait

```mermaid
flowchart TD
    A[État de l'agent de veille<br/>+ recherche web] --> B[Synthèse par Claude Sonnet<br/>5 infos, tendances, à surveiller]
    B --> C[3 brouillons LinkedIn<br/>actu, fond, cas concret]
    C --> D[Correcteur de français<br/>règles fixes + 2e appel]
    D --> E[Cartes Trello « À relire »]
    F[data/posts.json<br/>statistiques publiées] --> G[Analyse des performances]
    G --> H[agents/consignes.md<br/>règles apprises]
    G --> I[Suggestions de voix<br/>à valider par l'humain]
    B --> J[Carte de synthèse<br/>+ résumé Telegram]
```

Le lundi et le jeudi à 7 h (heure de Paris) :

1. **Synthèse** : Claude Sonnet part des événements relevés par l'[agent de veille](https://github.com/ludwigmrs/veille-ia-agent) et complète par la recherche web. Il en sort les 5 infos marquantes, les tendances de fond, ce qu'il faut surveiller et une rubrique « IA et éducation ».
2. **Brouillons LinkedIn** : trois posts pour un public non technique (dirigeants, écoles, organismes de formation) : une actu vulgarisée, un post de fond ou d'avis, un cas d'usage réel trouvé par recherche web. Chaque fait a sa source, à mettre en premier commentaire.
3. **Relecture de langue** : un second passage ne corrige que le français. Il s'appuie sur des règles fixes ([`motifs.json`](agents/langue/motifs.json) : typographie, calques de l'anglais, phrases trop longues) et sur [`LANGUE.md`](LANGUE.md). Si la relecture tombe en panne, le brouillon d'origine est gardé.
4. **Analyse des performances** : à partir des statistiques des posts publiés, l'agent classe les meilleurs et les moins bons, compare les brouillons d'agent aux posts retouchés à la main, et écrit des règles dans `agents/consignes.md`. Ces règles sont lues par les agents au brouillon suivant.
5. **Il ne modifie jamais la voix seul.** Une règle de voix proposée arrive sur une carte Trello : l'humain décide de l'ajouter ou non à `VOICE.md`.

## Les garde-fous

- **Honnêteté.** Les consignes interdisent toute anecdote, tout client, chiffre ou citation inventés. Un avis est présenté comme un avis.
- **Contenu web traité comme une donnée.** Claude tourne dans un dossier temporaire vide, avec les seuls outils WebSearch et WebFetch, sans autre secret que son jeton.
- **Quota.** Si la limite d'usage de Claude est atteinte, un message clair part sur Telegram avec l'heure de reprise.

## Organisation du code

| Fichier | Rôle |
|---|---|
| [`agents/synthese/run.mjs`](agents/synthese/run.mjs) | Un passage complet |
| [`agents/synthese/lib/prompts.mjs`](agents/synthese/lib/prompts.mjs) | Consignes de synthèse, de rédaction LinkedIn et d'analyse |
| [`agents/synthese/lib/analysis.mjs`](agents/synthese/lib/analysis.mjs) | Taux d'engagement, classement, lien entre post publié et brouillon (logique pure) |
| [`agents/synthese/lib/relecture.mjs`](agents/synthese/lib/relecture.mjs) | Correcteur de français, qui refuse une correction qui change les faits |
| [`agents/langue/lib/regles.mjs`](agents/langue/lib/regles.mjs) | Contrôle de langue sans modèle |
| [`agents/veille/lib/services.mjs`](agents/veille/lib/services.mjs) | Claude (via le CLI Claude Code), Trello, Telegram (partagé avec l'agent de veille) |

JavaScript (Node 20+), **aucune dépendance npm**. 15 tests : `npm test`.

## L'installer chez toi

1. Fais un fork du dépôt.
2. Remplis [`VOICE.md`](VOICE.md). Ajuste [`LANGUE.md`](LANGUE.md) si tu veux.
3. Crée un tableau Trello avec les colonnes « Idées de sujets », « À relire », « Prêt », « Publié ».
4. Dans *Settings → Secrets and variables → Actions*, ajoute les secrets de [`.env.example`](.env.example) et la variable `TRELLO_BOARD`. Facultatif : `VEILLE_REPO` (ex. `mon-compte/veille-ia-agent`) pour partir de l'état de l'agent de veille.
5. Pour l'analyse, ajoute tes statistiques dans `data/posts.json` au format de [`data/posts.example.json`](data/posts.example.json).
6. Lance le workflow « Synthèse » à la main avec `dry_run` coché pour un essai.

En local : `node --env-file=.env agents/synthese/run.mjs` avec `DRY_RUN=true` et `FORCE=true`.

## Limites

- L'analyse ne vaut que ce que valent les statistiques fournies. Sur peu de posts, ses règles sont des pistes, pas des conclusions.
- Le correcteur ne voit pas tout : il attrape la forme mieux que le sens. Une relecture humaine reste nécessaire.

## Voir aussi

- [veille-ia-agent](https://github.com/ludwigmrs/veille-ia-agent) : la veille IA qui alimente cette synthèse.
- [x-analytics-agent](https://github.com/ludwigmrs/x-analytics-agent) : l'analyse des statistiques X, sans API (résumé et post-mortem).

## Licence

MIT
