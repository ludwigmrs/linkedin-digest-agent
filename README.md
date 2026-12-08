# LinkedIn digest agent

Twice a week, this agent writes a digest of AI news and suggests three LinkedIn post drafts, checked by a French proofreader. It also analyzes how published posts performed and turns that into writing rules. **It never publishes anything on its own**: everything lands in Trello for review.

Extracted from my personal content production tool. This version keeps only the mechanics: my voice, my stats and my credentials are not included.

## What it does

```mermaid
flowchart TD
    A[News-watch agent state<br/>+ web search] --> B[Digest by Claude Sonnet<br/>5 key stories, trends, what to watch]
    B --> C[3 LinkedIn drafts<br/>news, deep dive, real use case]
    C --> D[French proofreader<br/>fixed rules + 2nd call]
    D --> E["Trello cards: À relire (to review)"]
    F[data/posts.json<br/>published post stats] --> G[Performance analysis]
    G --> H[agents/consignes.md<br/>learned rules]
    G --> I[Voice suggestions<br/>for the human to approve]
    B --> J[Digest card<br/>+ Telegram summary]
```

Every Monday and Thursday at 7 a.m. (Paris time):

1. **Digest**: Claude Sonnet starts from the events collected by the [news-watch agent](https://github.com/ludwigmrs/ai-news-agent) and fills the gaps with web search. It produces the 5 key stories, underlying trends, what to watch, and an "AI and education" section.
2. **LinkedIn drafts**: three posts for a non-technical audience (executives, schools, training organizations): a news story made accessible, a deep-dive or opinion post, and a real use case found through web search. Every fact has its source, to be posted as the first comment.
3. **Language review**: a second pass only fixes the French. It relies on fixed rules ([`motifs.json`](agents/langue/motifs.json): typography, anglicisms, overly long sentences) and on [`LANGUE.md`](LANGUE.md). If the review fails, the original draft is kept.
4. **Performance analysis**: from the stats of published posts, the agent ranks the best and worst ones, compares agent drafts with posts edited by hand, and writes rules to `agents/consignes.md`. The agents read these rules on the next drafting run.
5. **It never changes the voice on its own.** A suggested voice rule arrives on a Trello card: the human decides whether to add it to `VOICE.md`.

## Safeguards

- **Honesty.** The instructions forbid any made-up anecdote, client, number or quote. An opinion is presented as an opinion.
- **Web content treated as data.** Claude runs in an empty temporary folder, with only the WebSearch and WebFetch tools and no secret other than its own token.
- **Quota.** If Claude's usage limit is reached, a clear Telegram message is sent with the time it will resume.

## Code layout

| File | Role |
|---|---|
| [`agents/synthese/run.mjs`](agents/synthese/run.mjs) | One full run |
| [`agents/synthese/lib/prompts.mjs`](agents/synthese/lib/prompts.mjs) | Instructions for the digest, LinkedIn drafting and analysis |
| [`agents/synthese/lib/analysis.mjs`](agents/synthese/lib/analysis.mjs) | Engagement rate, ranking, matching published posts to drafts (pure logic) |
| [`agents/synthese/lib/relecture.mjs`](agents/synthese/lib/relecture.mjs) | French proofreader, which rejects any correction that changes the facts |
| [`agents/langue/lib/regles.mjs`](agents/langue/lib/regles.mjs) | Language checks without a model |
| [`agents/veille/lib/services.mjs`](agents/veille/lib/services.mjs) | Claude (via the Claude Code CLI), Trello, Telegram (shared with the news-watch agent) |

JavaScript (Node 20+), **no npm dependencies**. 15 tests: `npm test`.

## Set it up yourself

1. Fork the repository.
2. Fill in [`VOICE.md`](VOICE.md). Adjust [`LANGUE.md`](LANGUE.md) if you like.
3. Create a Trello board with the columns "Idées de sujets", "À relire", "Prêt", "Publié" (topic ideas, to review, ready, published). The column names are used by the code as-is.
4. In *Settings → Secrets and variables → Actions*, add the secrets from [`.env.example`](.env.example) and the `TRELLO_BOARD` variable. Optional: `VEILLE_REPO` (e.g. `your-account/ai-news-agent`) to start from the news-watch agent's state.
5. For the analysis, add your stats to `data/posts.json` using the format of [`data/posts.example.json`](data/posts.example.json).
6. Run the "Synthèse" workflow manually with `dry_run` checked for a test.

Locally: `node --env-file=.env agents/synthese/run.mjs` with `DRY_RUN=true` and `FORCE=true`.

## Limitations

- The analysis is only as good as the stats you provide. With few posts, its rules are leads, not conclusions.
- The proofreader does not catch everything: it handles form better than meaning. A human review is still needed.
- Drafts and the digest are written in French.

## See also

- [ai-news-agent](https://github.com/ludwigmrs/ai-news-agent): the AI news watch that feeds this digest.
- [x-analytics-agent](https://github.com/ludwigmrs/x-analytics-agent): X analytics without the API (summary and post-mortem).

## License

MIT
