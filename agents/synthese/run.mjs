// Agent synthèse : lundi et jeudi à 7 h (Paris). Fonctionnement d'ensemble : README.md.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { periodStart, parisHour, rankPosts, topFlop, findPostUrls, matchDrafts } from './lib/analysis.mjs';
import { recapPrompt, linkedinPrompt, analysisPrompt } from './lib/prompts.mjs';
import { claudeSonnet, loadBoard, createCard, boardCards, cardComments, telegram, QuotaError, quotaMessage } from '../veille/lib/services.mjs';
import { parisTime } from '../veille/lib/logic.mjs';
import { proofread, proofreadNote, PROOFREAD_TIMEOUT_MS } from './lib/relecture.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(HERE, '..', '..');
const DRY = process.env.DRY_RUN === 'true';
const FORCE = process.env.FORCE === 'true';
const WEB = ['WebSearch', 'WebFetch'];

const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
const read = (p) => (fs.existsSync(p) ? fs.readFileSync(p, 'utf8') : '');
const day = (d) => new Intl.DateTimeFormat('fr-FR', { timeZone: 'Europe/Paris', day: '2-digit', month: '2-digit' }).format(d);

const voice = {
  voice: read(path.join(ROOT, 'VOICE.md')),
  learned: read(path.join(ROOT, 'agents', 'consignes.md')),
  langue: read(path.join(ROOT, 'LANGUE.md')),
};

function renderLinkedIn(post, model, now, note) {
  return `${post.text}

### Sources (à mettre en premier commentaire)

${(post.sources ?? []).map((s) => `- ${s}`).join('\n') || '- (aucune : post d\'opinion)'}

---
Type : ${post.type} · Rédigé par : ${model} · Proposé le ${parisTime(now.toISOString())}
${note}`;
}

function renderSynthesis({ recap, from, to, posts, analysis, health }) {
  const out = [`Période : ${from} au ${to}`, '', '## Les 5 infos marquantes', ''];
  recap.top.forEach((t, i) => out.push(`${i + 1}. **${t.title}** : ${t.why}`, ...(t.sources ?? []).map((s) => `   - ${s}`)));
  out.push('', '## Tendances de fond', '', ...recap.trends.map((t) => `- **${t.title}** : ${t.explanation}`));
  out.push('', '## À surveiller', '', ...(recap.watch ?? []).map((w) => `- ${w}`));
  if (recap.education?.length) out.push('', '## IA et éducation (France)', '', ...recap.education.map((e) => `- ${e.title} : ${e.source}`));
  out.push('', '## Brouillons LinkedIn proposés', '', ...posts.map((p) => `- ${p.title} (${p.type})`));
  out.push('', '## Analyse de tes posts', '');
  if (!analysis) out.push('Pas encore de données : ajoute tes statistiques dans data/posts.json (modèle : data/posts.example.json).');
  else if (analysis.empty) out.push('Aucun post publié sur la période dans les données importées.');
  else {
    out.push(analysis.summary, '', '**Meilleurs posts**', ...analysis.top.map((p) => `- ${p.rate}% · ${p.network} · ${(p.text ?? '').slice(0, 80)}… ${p.url ?? ''}`));
    if (analysis.flop.length) out.push('', '**Moins bons posts**', ...analysis.flop.map((p) => `- ${p.rate}% · ${p.network} · ${(p.text ?? '').slice(0, 80)}… ${p.url ?? ''}`));
    out.push('', '**Ce qui marche**', ...analysis.patterns.map((p) => `- ${p}`));
    if (analysis.draft_comparison) out.push('', `**Brouillons d'agent** : ${analysis.draft_comparison}`);
    out.push('', '**Recommandations**', ...analysis.recommendations.map((r) => `- ${r}`));
  }
  out.push('', '## État des sources', '', health);
  return out.join('\n');
}

async function analyse(board, since) {
  const file = path.join(ROOT, 'data', 'posts.json');
  if (!fs.existsSync(file)) return null;
  const ranked = rankPosts(JSON.parse(fs.readFileSync(file, 'utf8')).posts ?? [], since);
  if (!ranked.length) return { empty: true };

  // Brouillons publiés : liens collés dans la carte (description ou commentaires)
  const cards = DRY ? [] : (await boardCards(board)).filter((c) => c.idList === board.lists.published);
  const withUrls = [];
  for (const c of cards) {
    const comments = await cardComments(c.id);
    const urls = [c.desc, ...comments.map((a) => a.data?.text ?? '')].flatMap(findPostUrls);
    if (urls.length) withUrls.push({ ...c, urls });
  }
  const matched = matchDrafts(ranked, withUrls);
  const { top, flop } = topFlop(matched);
  const result = claudeSonnet(analysisPrompt({ ranked: matched, top, flop, learned: voice.learned, voiceText: voice.voice }));
  return { ...result, top, flop };
}

function healthLine(veilleState) {
  const h = Object.entries(veilleState.health ?? {}).filter(([, v]) => v.fails > 0);
  if (!h.length) return 'Toutes les sources répondent.';
  return h.map(([id, v]) => `- ${id} : ${v.fails} échec(s) de suite (${v.lastError})`).join('\n');
}

async function main() {
  const now = new Date();
  if (!FORCE && parisHour(now) !== 7) return log(`Il est ${parisHour(now)} h à Paris : la synthèse ne tourne qu'à 7 h.`);

  const since = periodStart(now);
  const from = day(since);
  const to = day(now);
  const veilleState = JSON.parse(read(process.env.VEILLE_STATE || '') || '{}');
  const clusters = (veilleState.clusters ?? []).filter((c) => Date.parse(c.firstSeen) >= since.getTime());
  log(`Période ${from} → ${to} : ${clusters.length} événement(s) relevé(s) par la veille`);

  const board = DRY ? null : await loadBoard(process.env.TRELLO_BOARD);

  // 1. Récap
  const recap = claudeSonnet(recapPrompt({ clusters, from, to }), { tools: WEB });
  if (!Array.isArray(recap.top) || !Array.isArray(recap.trends)) throw new Error('récap invalide');
  log(`Récap : ${recap.top.length} infos, ${recap.trends.length} tendances`);

  // 2. Brouillons LinkedIn (Sonnet)
  const ideas = DRY ? [] : (await boardCards(board)).filter((c) => c.idList === board.lists.ideas).map((c) => c.name);
  const li = claudeSonnet(linkedinPrompt({ voice, recap, ideas }), { tools: WEB });
  const posts = (li.posts ?? []).filter((p) => typeof p.text === 'string' && p.text.trim());
  log(`LinkedIn : ${posts.length} brouillon(s)`);
  let proofQuota = false;
  for (const p of posts) {
    // Relecture de langue : second passage, qui ne corrige que le français (LANGUE.md).
    // Elle ne fait jamais perdre un brouillon : panne ou quota, le texte d'origine part sur la carte.
    const checked = proofread(p.text, { langue: voice.langue, claude: (q) => claudeSonnet(q, { timeoutMs: PROOFREAD_TIMEOUT_MS }), log, skip: proofQuota });
    if (checked.quota) proofQuota = true;
    p.text = checked.text;
    const desc = renderLinkedIn(p, 'Claude Sonnet', now, proofreadNote(checked));
    if (DRY) { log(`[DRY] [LinkedIn] ${p.title}\n${desc}\n`); continue; }
    await createCard(board, { list: 'review', name: `[LinkedIn] ${p.title}`, desc, labels: ['linkedin'] });
  }

  // 3. Analyse des performances
  let analysis = null;
  try { analysis = await analyse(board, since); } catch (e) { log('Analyse KO :', e.message); }
  if (analysis && !analysis.empty) {
    if (Array.isArray(analysis.consignes) && analysis.consignes.length) {
      const md = `# Consignes apprises\n\nRègles de rédaction tirées de l'analyse des performances (agent synthèse, ${parisTime(now.toISOString())}).\nCe fichier est lu par les agents à chaque brouillon. Il complète \`VOICE.md\` sans le remplacer.\n\n${analysis.consignes.map((c) => `- ${c}`).join('\n')}\n`;
      if (!DRY) fs.writeFileSync(path.join(ROOT, 'agents', 'consignes.md'), md);
      log('Consignes mises à jour');
    }
    for (const s of analysis.voice_suggestions ?? []) {
      if (DRY) { log(`[DRY] Suggestion de voix : ${s.rule}`); continue; }
      await createCard(board, { list: 'review', name: `Suggestion de règle de voix : ${s.rule.slice(0, 80)}`, desc: `**Règle proposée** : ${s.rule}\n\n**Pourquoi** : ${s.why}\n\nSi tu l'acceptes, ajoute-la toi-même dans VOICE.md. L'agent ne modifie jamais ce fichier.`, labels: ['voice'] });
    }
  }

  // 4. Carte de synthèse + résumé Telegram
  const desc = renderSynthesis({ recap, from, to, posts, analysis, health: healthLine(veilleState) });
  if (DRY) return log(`[DRY] Synthèse du ${to}\n${desc}`);
  const card = await createCard(board, { list: 'review', name: `Synthèse du ${to}`, desc, labels: ['synthese'] });
  const summary = [
    `Synthèse du ${to} (${from} → ${to})`,
    '',
    ...recap.top.map((t, i) => `${i + 1}. ${t.title}`),
    '',
    `${posts.length} brouillon(s) LinkedIn à relire.`,
    analysis && !analysis.empty ? `Analyse : ${analysis.summary}` : 'Analyse : pas encore de données.',
    '',
    `Carte : ${card.shortUrl}`,
  ].join('\n');
  try { await telegram(summary); } catch (e) { log('Telegram KO', e.message); }
  log('Synthèse terminée.');
}

main().catch(async (e) => {
  if (e instanceof QuotaError) {
    // Cas prévu : message clair, pas de trace brute. La synthèse n'est pas faite, le passage reste rouge.
    const text = `${quotaMessage(e)}. La synthèse n'a pas été faite : à relancer à la main après cette heure (FORCE=true).`;
    log(text);
    if (!DRY) { try { await telegram(text); } catch (err) { log('Telegram KO', err.message); } }
  } else console.error(e);
  process.exit(1);
});
