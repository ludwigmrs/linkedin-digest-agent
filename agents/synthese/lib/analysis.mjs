// Analyse des performances (logique pure, testée).
//
// Entrée : data/posts.json, rempli à partir des exports de statistiques (voir data/posts.example.json).
// Format attendu :
// { "posts": [ { "network": "linkedin" | "x" | "tiktok", "id": "...", "url": "...", "date": "ISO",
//                "text": "...", "impressions": 0, "likes": 0, "comments": 0, "shares": 0,
//                "followers": 0, "engagements": 0 } ] }
// "impressions" peut manquer (X sans Premium) : le taux est alors calculé sur "followers".
// "engagements" (total) sert quand l'export ne détaille pas j'aime / commentaires / partages.

/** Nombre d'interactions : détail si connu, sinon total "engagements". */
export function interactions(p) {
  const detail = [p.likes, p.comments, p.shares].filter((v) => typeof v === 'number');
  if (detail.length) return detail.reduce((a, b) => a + b, 0);
  return p.engagements ?? 0;
}

/** Taux d'engagement en %, ou null si aucune base de calcul. */
export function engagement(p) {
  const total = interactions(p);
  const base = p.impressions || p.followers;
  return base ? Math.round((total / base) * 10000) / 100 : null;
}

export const engagementBasis = (p) => (p.impressions ? 'impressions' : p.followers ? 'abonnés' : null);

/** Posts publiés depuis `since`, avec leur taux, triés du meilleur au moins bon. */
export function rankPosts(posts, since) {
  return posts
    .filter((p) => p.date && Date.parse(p.date) >= since.getTime())
    .map((p) => ({ ...p, rate: engagement(p), basis: engagementBasis(p) }))
    .filter((p) => p.rate !== null)
    .sort((a, b) => b.rate - a.rate);
}

export function topFlop(ranked, n = 3) {
  if (ranked.length <= n) return { top: ranked, flop: [] };
  return { top: ranked.slice(0, n), flop: ranked.slice(-Math.min(n, ranked.length - n)).reverse() };
}

const POST_URL = /https?:\/\/(?:www\.)?(?:x\.com|twitter\.com|linkedin\.com|tiktok\.com)\/[^\s)>\]]+/gi;

/** Liens de posts publiés trouvés dans un texte (description ou commentaire de carte). */
export const findPostUrls = (text = '') => [...text.matchAll(POST_URL)].map((m) => normalizeUrl(m[0]));

/** Normalise une URL de post pour comparer brouillon et export. */
export function normalizeUrl(u) {
  try {
    const url = new URL(u.replace('twitter.com', 'x.com'));
    const statusId = url.pathname.match(/\/status\/(\d+)/)?.[1];
    if (statusId) return `x:${statusId}`;
    const video = url.host.endsWith('tiktok.com') && url.pathname.match(/\/video\/(\d+)/)?.[1];
    if (video) return `tiktok:${video}`;
    const activity = url.href.match(/activity[-:](\d{10,})/)?.[1];
    if (activity) return `linkedin:${activity}`;
    return `${url.host}${url.pathname}`.replace(/\/$/, '');
  } catch { return u; }
}

/** Associe chaque post publié à la carte Trello qui en était le brouillon. */
export function matchDrafts(ranked, cardsWithUrls) {
  const byUrl = new Map();
  for (const c of cardsWithUrls) for (const u of c.urls) byUrl.set(u, c);
  return ranked.map((p) => ({ ...p, draft: byUrl.get(normalizeUrl(p.url ?? '')) ?? null }));
}

/** Plage de la synthèse : depuis la précédente (jeudi → lundi = 4 jours, lundi → jeudi = 3 jours). */
export function periodStart(now) {
  const parisDay = new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Paris', weekday: 'short' }).format(now);
  const days = parisDay === 'Thu' ? 3 : 4;
  return new Date(now.getTime() - days * 24 * 3600e3);
}

/** Heure de Paris (0-23), pour ne lancer la synthèse qu'à 7 h toute l'année. */
export const parisHour = (now) => Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Europe/Paris', hour: 'numeric', hour12: false }).format(now));
