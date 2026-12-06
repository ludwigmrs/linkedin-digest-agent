import { test } from 'node:test';
import assert from 'node:assert/strict';
import { engagement, rankPosts, topFlop, findPostUrls, normalizeUrl, matchDrafts, periodStart, parisHour } from '../lib/analysis.mjs';

test('engagement : sur impressions, sinon sur abonnés, sinon null', () => {
  assert.equal(engagement({ likes: 40, comments: 5, shares: 5, impressions: 1000 }), 5);
  assert.equal(engagement({ likes: 10, followers: 500 }), 2);
  assert.equal(engagement({ likes: 10 }), null);
  assert.equal(engagement({ engagements: 30, impressions: 1000 }), 3, 'total si pas de détail');
});

test('rankPosts : période, tri décroissant, ignore les posts sans base', () => {
  const since = new Date('2026-11-24T00:00:00Z');
  const ranked = rankPosts([
    { id: 'a', date: '2026-11-25T10:00:00Z', likes: 1, impressions: 100 },
    { id: 'b', date: '2026-11-26T10:00:00Z', likes: 9, impressions: 100 },
    { id: 'old', date: '2026-11-01T10:00:00Z', likes: 50, impressions: 100 },
    { id: 'nobase', date: '2026-11-26T10:00:00Z', likes: 3 },
  ], since);
  assert.deepEqual(ranked.map((p) => p.id), ['b', 'a']);
});

test('topFlop : pas de chevauchement quand il y a peu de posts', () => {
  const r = [1, 2, 3, 4].map((id) => ({ id }));
  assert.deepEqual(topFlop(r), { top: [r[0], r[1], r[2]], flop: [r[3]] });
  assert.deepEqual(topFlop(r.slice(0, 2)).flop, []);
});

test('URLs : X et LinkedIn normalisées, twitter.com = x.com', () => {
  assert.equal(normalizeUrl('https://twitter.com/me/status/123?s=20'), 'x:123');
  assert.equal(normalizeUrl('https://www.linkedin.com/posts/me_sujet-activity-7266123456789012345-abcd'), 'linkedin:7266123456789012345');
  assert.equal(normalizeUrl('https://www.linkedin.com/feed/update/urn:li:activity:7266123456789012345/'), 'linkedin:7266123456789012345');
  assert.deepEqual(findPostUrls('Publié : https://x.com/me/status/99 et voilà'), ['x:99']);
});

test('matchDrafts relie un post publié à sa carte', () => {
  const ranked = [{ id: 'p', url: 'https://x.com/me/status/99' }, { id: 'q', url: 'https://x.com/me/status/1' }];
  const out = matchDrafts(ranked, [{ name: 'carte', urls: ['x:99'] }]);
  assert.equal(out[0].draft.name, 'carte');
  assert.equal(out[1].draft, null);
});

test('période et heure de Paris', () => {
  const thursday = new Date('2026-11-26T06:00:00Z');
  const monday = new Date('2026-11-30T06:00:00Z');
  assert.equal(Math.round((thursday - periodStart(thursday)) / 864e5), 3);
  assert.equal(Math.round((monday - periodStart(monday)) / 864e5), 4);
  assert.equal(parisHour(new Date('2026-11-30T06:00:00Z')), 7); // hiver : UTC+1
  assert.equal(parisHour(new Date('2026-06-01T05:00:00Z')), 7); // été : UTC+2
});
