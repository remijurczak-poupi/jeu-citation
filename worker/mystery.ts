// Mystery player: second daily game. One hidden player a day, the same for everyone;
// players ask yes/no questions from a guided list and try to name them in 20 questions or fewer.
import { clubIndex, data, playerIndex, playerStints } from './data';
import extraRaw from '../src/data/mystery-extra.json';
import type { Continent, LeagueId, MysteryMeta, MysteryNum, MysteryQuestion, MysteryReveal } from '../shared/types';
import { CONTINENTS, MYSTERY_NUMS } from '../shared/types';

/** Full careers, birthplaces and youth clubs of the players that can be picked (scripts/build-mystery-extra.mjs). */
interface Extra {
  clubs: Record<string, { n: string; nf?: string; c: string }>;
  players: Record<string, { s?: [string, number | null, number | null][]; y?: string[]; b?: { n: string; nf?: string; c: string } }>;
}
const extra = extraRaw as unknown as Extra;
const extraOf = (p: number) => extra.players[data.players[p].q];
const BIG5_COUNTRY: Record<string, string> = { PL: 'GB', L1: 'FR', LL: 'ES', SA: 'IT', BL: 'DE' };
/** Country of a club: from the extra data, else from its big-5 league. */
function clubCountry(q: string): string {
  const e = extra.clubs[q];
  if (e?.c) return e.c === 'MC' ? 'FR' : e.c; // Monaco plays in the French league
  const i = clubIndex(q);
  const lg = i !== undefined ? Object.keys(data.clubs[i].l)[0] : undefined;
  return lg ? BIG5_COUNTRY[lg] ?? '' : '';
}
/** Senior clubs (Wikidata ids) over the whole career: extra data plus the big-5 stints. */
function allClubs(p: number): Set<string> {
  const out = new Set((extraOf(p)?.s ?? []).map((s) => s[0]));
  for (const st of playerStints(p)) out.add(data.clubs[st[1]].q);
  return out;
}
/** Club now: an open stint in the extra data, else the big-5 one. */
function clubsNow(p: number): string[] {
  if (!data.players[p].x) return [];
  const big = currentClubs(p).map((c) => data.clubs[c].q);
  const s = extraOf(p)?.s ?? [];
  const open = s.filter((x) => x[1] !== null && x[2] === null && x[1] >= data.currentSeason - 6);
  // The latest open stint wins (Wikidata sometimes leaves an old one open).
  const latest = open.sort((a, b) => b[1]! - a[1]!)[0];
  if (latest && !big.length) return [latest[0]];
  if (latest && big.length && latest[1]! > data.currentSeason - 1 && !big.includes(latest[0])) return [latest[0]];
  return big;
}
/** Clubs, countries and lists for the question builder. */
let metaCache: MysteryMeta | null = null;
export function mysteryMeta(): MysteryMeta {
  if (metaCache) return metaCache;
  const big = new Set(data.clubs.map((c) => c.q));
  const uses = new Map<string, number>();
  const countries = new Map<string, number>(), births = new Map<string, number>();
  for (const e of Object.values(extra.players)) {
    for (const q of new Set([...(e.s ?? []).map((s) => s[0]), ...(e.y ?? [])])) {
      uses.set(q, (uses.get(q) ?? 0) + 1);
      const c = extra.clubs[q]?.c;
      if (c) countries.set(c, (countries.get(c) ?? 0) + 1);
    }
    if (e.b?.c) births.set(e.b.c, (births.get(e.b.c) ?? 0) + 1);
  }
  const byCount = (m: Map<string, number>) => [...m].sort((a, b) => b[1] - a[1]).map(([c]) => c);
  metaCache = {
    clubs: [...uses].filter(([q, n]) => n >= 2 && !big.has(q) && extra.clubs[q]).map(([q]) => ({ q, ...extra.clubs[q] })),
    clubCountries: byCount(countries),
    birthCountries: byCount(births),
  };
  return metaCache;
}
const validClub = (q: unknown): q is string => typeof q === 'string' && (clubIndex(q) !== undefined || !!extra.clubs[q]);
const validCountry = (c: unknown): c is string => typeof c === 'string' && /^[A-Z]{2}$/.test(c);
/** The country a player represents, as an ISO code of a state (home nations count as GB). */
const stateOf = (cc?: string) => (cc?.startsWith('GB') ? 'GB' : cc?.split('-')[0] ?? '');

export const MYSTERY_EPOCH = Date.UTC(2026, 10, 23); // mystery player #1

export function mysteryNumber(date: string): number {
  return Math.round((Date.parse(date + 'T00:00:00Z') - MYSTERY_EPOCH) / 86400000) + 1;
}
/** Odd days easy (very famous players), even days hard. */
export const mysteryDifficulty = (date: string): 'easy' | 'hard' => (mysteryNumber(date) % 2 === 1 ? 'easy' : 'hard');

const CONTINENT_OF: Record<string, Continent> = {};
const add = (c: Continent, codes: string) => { for (const k of codes.split(' ')) CONTINENT_OF[k] = c; };
add('EU', 'AD AL AM AT AZ BA BE BG BY CH CY CZ DD DE DK EE ES ES-CT FI FO FR GB GB-ENG GB-JSY GB-NIR GB-SCT GB-UKM GB-WLS GE GI GR HR HU IE IL IS IT JE KZ LI LT LU LV MC MD ME MK MT NL NO PL PT RO RS RU SE SI SK SM SU TR UA XK YU');
add('AF', 'AO BF BI BJ CD CF CG CI CM CV DJ DZ EG ER GA GH GM GN GQ GW KE KM LR LY MA MG ML MR MU MW MZ NA NE NG RE RW SC SD SL SN SO SS TD TG TN TZ UG ZA ZM ZW');
add('SA', 'AR BO BR CL CO EC GY PE PY SR UY VE GF FR-973');
add('NA', 'AG AN BB BM CA CR CU CW DM DO GD GP GT HN HT JM KN LC MF MQ MS MX NI NL-CW PA PR SV TC TT US US-PR FR-971 FR-972 FR-MF');
add('AS', 'AE AF BD BH BN CN CN-HK HK ID IN IQ IR JO JP KG KH KP KR KW LA LB LK MN MY OM PH PK PS QA SA SG SY TH TJ TL TM TW UZ VN YE');
add('OC', 'AU FJ NC FR-NC NZ WS MP US-MP');
export const continentOf = (cc?: string): Continent | undefined => (cc ? CONTINENT_OF[cc] : undefined);

const LEAGUES = () => data.leagues.map((l) => l.id);
const lastSeason = (p: number, s: number, e: number) => (e >= 0 ? e : data.players[p].x ? data.currentSeason : s);

/** Leagues the player played in: a stint counts when it overlaps the club's seasons in that league,
 *  or when it started before 2000 (club seasons are only known since then). */
function leaguesOf(p: number): Set<LeagueId> {
  const out = new Set<LeagueId>();
  for (const [, club, s, e] of playerStints(p)) {
    for (const [lg, years] of Object.entries(data.clubs[club].l) as [LeagueId, number[]][]) {
      if (!years.length) continue;
      if (s < 0 || s < data.firstSeason) { out.add(lg); continue; }
      const end = lastSeason(p, s, e);
      if (years.some((y) => y >= s && y <= end)) out.add(lg);
    }
  }
  return out;
}
/** A season-based honour won with one of the player's clubs while he was there. */
function seasonHonour(p: number, has: (club: number, y: number) => boolean): boolean {
  for (const [, club, s, e] of playerStints(p)) {
    if (s < 0) continue;
    for (let y = s; y <= lastSeason(p, s, e); y++) if (has(club, y)) return true;
  }
  return false;
}

/** Seasons (start years, since 2000) the player spent at a club that was in a big-5 league that season. */
function bigSeasons(p: number): Set<number> {
  const out = new Set<number>();
  for (const [, club, s, e] of playerStints(p)) {
    if (s < 0) continue;
    const years = new Set(Object.values(data.clubs[club].l).flat());
    for (let y = Math.max(s, data.firstSeason); y <= lastSeason(p, s, e); y++) if (years.has(y)) out.add(y);
  }
  return out;
}
/** Clubs the player is at this season (active players only). */
function currentClubs(p: number): number[] {
  if (!data.players[p].x) return [];
  return playerStints(p).filter(([, , s, e]) => s >= 0 && lastSeason(p, s, e) >= data.currentSeason).map((st) => st[1]);
}
const fold = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
/** First letter of the last word of the displayed name (Kylian Mbappé → M, Neymar → N). */
const nameWords = (p: number) => data.players[p].n.replace(/\s*\(.*\)\s*/g, ' ').split(/\s+/).filter((w) => /\p{L}/u.test(w));
/** Home nations count as the United Kingdom (the Premier League's country). */
const homeCountry = (cc?: string) => (cc?.startsWith('GB') ? 'GB' : cc?.split('-')[0] ?? '');
/** Same club in the same season, both dated. */
function teammates(a: number, b: number): boolean {
  for (const [, ca, sa, ea] of playerStints(a)) {
    if (sa < 0) continue;
    for (const [, cb, sb, eb] of playerStints(b)) {
      if (cb !== ca || sb < 0) continue;
      if (Math.max(sa, sb) <= Math.min(lastSeason(a, sa, ea), lastSeason(b, sb, eb))) return true;
    }
  }
  return false;
}
export function initialOf(p: number): string {
  const words = nameWords(p);
  return fold(words[words.length - 1] ?? '').replace(/[^A-Z]/g, '').charAt(0);
}

export function numberOf(p: number, f: MysteryNum): number | undefined {
  const pl = data.players[p];
  switch (f) {
    case 'age': return pl.b ? new Date().getUTCFullYear() - pl.b : undefined;
    case 'birthYear': return pl.b;
    case 'height': return pl.h;
    case 'caps': return pl.i ?? 0;
    case 'clubs': return new Set(playerStints(p).map((s) => s[1])).size;
    case 'leagues': return leaguesOf(p).size;
    case 'debut': { const ys = [...bigSeasons(p)]; return ys.length ? Math.min(...ys) : undefined; }
    case 'seasons': return bigSeasons(p).size;
    case 'worldCups': return (pl.t ?? []).filter((t) => t.startsWith('WC')).length;
    case 'euros': return (pl.t ?? []).filter((t) => t.startsWith('EU')).length;
    case 'copas': return (pl.t ?? []).filter((t) => t.startsWith('CA')).length;
    case 'tournaments': return (pl.t ?? []).length;
    case 'countries': return leaguesOf(p).size; // one big-5 league per country
    case 'loyalty': {
      const per = new Map<number, Set<number>>();
      for (const [, club, s, e] of playerStints(p)) {
        if (s < 0) continue;
        const set = per.get(club) ?? per.set(club, new Set()).get(club)!;
        for (let y = s; y <= lastSeason(p, s, e); y++) set.add(y);
      }
      return Math.max(0, ...[...per.values()].map((x) => x.size));
    }
    case 'lastSeason': { const ys = [...bigSeasons(p)]; return ys.length ? Math.max(...ys) : undefined; }
    case 'uclSeasons': case 'uclWins': {
      const ys = new Set<number>();
      for (const [, club, s, e] of playerStints(p)) {
        if (s < 0) continue;
        const list = (f === 'uclWins' ? data.clubs[club].cw : data.clubs[club].cl) ?? [];
        for (let y = s; y <= lastSeason(p, s, e); y++) if (list.includes(y)) ys.add(y);
      }
      return ys.size;
    }
    case 'topScorerTimes': return (pl.ts ?? []).length;
    case 'allClubs': return allClubs(p).size;
    case 'allCountries': return new Set([...allClubs(p)].map(clubCountry).filter(Boolean)).size;
    case 'ballonDorTimes': return (pl.bd ?? []).length;
    case 'titles': {
      let n = 0;
      for (const [, club, s, e] of playerStints(p)) {
        if (s < 0) continue;
        const ch = Object.values(data.clubs[club].ch ?? {}).flat();
        for (let y = s; y <= lastSeason(p, s, e); y++) if (ch.includes(y)) n++;
      }
      return n;
    }
  }
}

/** Yes/no answer, or undefined when the question is not valid. */
export function answer(p: number, q: MysteryQuestion): boolean | undefined {
  const pl = data.players[p];
  const league = (v: unknown): v is LeagueId => LEAGUES().includes(v as LeagueId);
  switch (q?.k) {
    case 'num': {
      if (!MYSTERY_NUMS.includes(q.f) || !['gt', 'lt', 'eq'].includes(q.op) || !Number.isInteger(q.v) || q.v < 0 || q.v > 3000) return undefined;
      const n = numberOf(p, q.f);
      if (n === undefined) return false;
      return q.op === 'gt' ? n > q.v : q.op === 'lt' ? n < q.v : n === q.v;
    }
    case 'position': return ['GK', 'DF', 'MF', 'FW'].includes(q.v) ? !!pl.p?.includes(q.v) : undefined;
    case 'nation': return typeof q.v === 'string' && /^[A-Z]{2}(-[A-Z0-9]{2,3})?$/.test(q.v) ? pl.c?.[0] === q.v : undefined;
    case 'continent': return CONTINENTS.includes(q.v) ? continentOf(pl.c?.[0]) === q.v : undefined;
    case 'dual': return (pl.c?.length ?? 0) >= 2;
    case 'active': return !!pl.x;
    case 'international': return !!pl.i;
    case 'league': return league(q.v) ? leaguesOf(p).has(q.v) : undefined;
    case 'club': return validClub(q.v) ? allClubs(p).has(q.v) : undefined;
    case 'clubNowIn':
      if (!league(q.v)) return undefined;
      return playerStints(p).some((s) => !!data.clubs[s[1]].l[q.v]?.includes(data.currentSeason));
    case 'nowLeague': {
      if (q.v !== 'other' && !league(q.v)) return undefined;
      const now = currentClubs(p);
      const inLeague = (lg: LeagueId) => now.some((c) => !!data.clubs[c].l[lg]?.includes(data.currentSeason));
      return q.v === 'other' ? !!pl.x && !LEAGUES().some(inLeague) : inLeague(q.v);
    }
    case 'nowClub': return validClub(q.v) ? clubsNow(p).includes(q.v) : undefined;
    case 'playedCountry': return validCountry(q.v) ? [...allClubs(p)].some((c) => clubCountry(c) === q.v) : undefined;
    case 'playedContinent': return CONTINENTS.includes(q.v) ? [...allClubs(p)].some((c) => continentOf(clubCountry(c)) === q.v) : undefined;
    case 'nowCountry': return validCountry(q.v) ? clubsNow(p).some((c) => clubCountry(c) === q.v) : undefined;
    case 'youthClub': return validClub(q.v) ? !!extraOf(p)?.y?.includes(q.v) : undefined;
    case 'youthCountry': return validCountry(q.v) ? !!extraOf(p)?.y?.some((c) => clubCountry(c) === q.v) : undefined;
    case 'youthHome': return !!extraOf(p)?.y?.some((c) => clubCountry(c) === stateOf(pl.c?.[0]));
    case 'bornCountry': return validCountry(q.v) ? extraOf(p)?.b?.c === q.v : undefined;
    case 'bornContinent': return CONTINENTS.includes(q.v) ? continentOf(extraOf(p)?.b?.c) === q.v : undefined;
    case 'bornHome': { const b = extraOf(p)?.b?.c; return !!b && b === stateOf(pl.c?.[0]); }
    case 'season':
      if (!Number.isInteger(q.v) || q.v < data.firstSeason || q.v > data.currentSeason) return undefined;
      return bigSeasons(p).has(q.v);
    case 'champion':
      if (q.v !== undefined && !league(q.v)) return undefined;
      return seasonHonour(p, (club, y) => {
        const ch = data.clubs[club].ch ?? {};
        return q.v ? !!ch[q.v]?.includes(y) : Object.values(ch).some((ys) => ys.includes(y));
      });
    case 'ucl':
      if (q.v !== 'played' && q.v !== 'won') return undefined;
      return seasonHonour(p, (club, y) => !!(q.v === 'won' ? data.clubs[club].cw : data.clubs[club].cl)?.includes(y));
    case 'tournament': {
      if (!['WC', 'EU', 'CA'].includes(q.v) || (q.year !== undefined && !Number.isInteger(q.year))) return undefined;
      const code = q.v + (q.year ?? '');
      return !!(q.won ? pl.w : pl.t)?.some((t) => t.startsWith(code));
    }
    case 'topScorer':
      if (q.v !== undefined && !league(q.v)) return undefined;
      return !!pl.ts?.some((t) => !q.v || t.startsWith(q.v));
    case 'ballonDor': return !!pl.bd?.length;
    case 'mononym': return nameWords(p).length === 1;
    case 'citizen': return typeof q.v === 'string' && /^[A-Z]{2}(-[A-Z0-9]{2,3})?$/.test(q.v) ? !!pl.c?.includes(q.v) : undefined;
    case 'multiPos': return (pl.p?.length ?? 0) >= 2;
    case 'anyTournament': return !!(q.won ? pl.w : pl.t)?.length;
    case 'teammate': {
      const o = typeof q.v === 'string' ? playerIndex(q.v) : undefined;
      if (o === undefined) return undefined;
      return o !== p && teammates(p, o);
    }
    case 'home': case 'abroad': {
      const home = homeCountry(pl.c?.[0]);
      const countries = [...leaguesOf(p)].map((lg) => data.leagues.find((l) => l.id === lg)!.country);
      return q.k === 'home' ? countries.includes(home) : countries.some((c) => c !== home);
    }
    case 'returned': {
      const seen: number[] = [];
      const sorted = playerStints(p).filter((s) => s[2] >= 0).sort((a, b) => a[2] - b[2]);
      for (let i = 0; i < sorted.length; i++) {
        const club = sorted[i][1];
        // Back at a club after playing somewhere else in between.
        if (seen.includes(club) && sorted[i - 1][1] !== club) return true;
        seen.push(club);
      }
      return false;
    }
    case 'lowerDiv': {
      if (q.v !== undefined && !league(q.v)) return undefined;
      for (const [, club, s, e] of playerStints(p)) {
        if (s < 0) continue;
        const cl = data.clubs[club];
        const lg = Object.keys(cl.l)[0] as LeagueId | undefined;
        if (!lg || (q.v && lg !== q.v)) continue;
        const top = new Set(Object.values(cl.l).flat());
        for (let y = Math.max(s, data.firstSeason); y <= Math.min(lastSeason(p, s, e), data.currentSeason); y++) if (!top.has(y)) return true;
      }
      // Clubs never in a top flight since 2000, in France, Spain, Italy or Germany (British clubs can be Scottish: left out).
      const big = new Set(data.clubs.map((c) => c.q));
      for (const [c, from, to] of extraOf(p)?.s ?? []) {
        const cc = extra.clubs[c]?.c;
        if (big.has(c) || !cc || cc === 'GB' || (from ?? 0) < data.firstSeason && (to ?? 9999) < data.firstSeason + 1) continue;
        if (q.v ? BIG5_COUNTRY[q.v] === cc : ['FR', 'ES', 'IT', 'DE'].includes(cc)) return true;
      }
      return false;
    }
    default: return undefined;
  }
}

/** Same question asked twice (it is not charged again). */
export const sameQuestion = (a: MysteryQuestion, b: MysteryQuestion) => JSON.stringify(normQ(a)) === JSON.stringify(normQ(b));
/** Keeps only the fields a question uses, in a fixed order. */
export function normQ(q: MysteryQuestion): MysteryQuestion {
  const o = q as unknown as Record<string, unknown>;
  const out: Record<string, unknown> = { k: o.k };
  if (o.k === 'num') { out.f = o.f; out.op = o.op; }
  if (o.v !== undefined && o.v !== null && o.v !== '') out.v = o.v;
  if (o.k === 'tournament' && o.year !== undefined && o.year !== null && o.year !== '') out.year = Number(o.year);
  if ((o.k === 'tournament' || o.k === 'anyTournament') && o.won === true) out.won = true;
  return out as unknown as MysteryQuestion;
}

let pools: { easy: number[]; hard: number[] } | null = null;
/** Candidates: born 1975 or later (careers the data knows well), a position, a nationality and a dated big-5 stint. */
function candidatePools() {
  if (pools) return pools;
  const ok = data.players
    .map((pl, p) => ({ pl, p }))
    .filter(({ pl, p }) => pl.b && pl.b >= 1975 && pl.p?.length && pl.c?.length && playerStints(p).some((s) => s[2] >= data.firstSeason))
    // Only players with the extra facts, so that questions on them never answer a wrong "no".
    .filter(({ pl }) => { const e = extra.players[pl.q]; return !!(e?.s?.length && e.b?.c && e.y?.length); })
    .sort((a, b) => b.pl.s - a.pl.s || a.p - b.p)
    .map(({ p }) => p);
  pools = { easy: ok.slice(0, 250), hard: ok.slice(250, 1000) };
  return pools;
}

function rng(seedText: string) {
  let h = 2166136261;
  for (const ch of seedText) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}

/** Picks the day's player, never one already used. The pick is then stored, so the day never changes afterwards. */
export function pickMystery(date: string, used: Set<string>): number {
  const pool = candidatePools()[mysteryDifficulty(date)];
  const fresh = pool.filter((p) => !used.has(data.players[p].q));
  const list = fresh.length ? fresh : pool;
  return list[Math.floor(rng('mystery:' + date)() * list.length)];
}

/** Clubs by importance: big-5 appearances when known, else about 25 games a season. */
function mainClubs(p: number): string[] {
  const weight = new Map<string, number>();
  const add = (q: string, w: number) => weight.set(q, Math.max(weight.get(q) ?? 0, 0) + w);
  const bigApps = new Map<string, number>();
  for (const [, club, s, e, apps] of playerStints(p)) {
    const q = data.clubs[club].q;
    const w = apps >= 0 ? apps : s >= 0 ? (lastSeason(p, s, e) - s + 1) * 25 : 0;
    bigApps.set(q, (bigApps.get(q) ?? 0) + w);
  }
  for (const [q, w] of bigApps) add(q, w);
  for (const [q, from, to] of extraOf(p)?.s ?? []) {
    if (bigApps.has(q) || from === null) continue;
    add(q, Math.max(1, (to ?? data.currentSeason + 1) - from) * 25);
  }
  return [...weight].sort((a, b) => b[1] - a[1]).map(([q]) => q);
}
export function clubLabel(q: string): string {
  const i = clubIndex(q);
  return i !== undefined ? data.clubs[i].n : extra.clubs[q]?.n ?? q;
}
/**
 * A hint's content. `known` = clubs the player already knows he played for (club hints taken, "yes" to a club question).
 * club1 is his main club. club3 is one of his 3 main clubs, never the main one (that is club1's job) nor one already
 * known: drawn among the next ones with the day as seed, so everyone in the same situation gets the same club.
 * null = nothing new to reveal.
 */
export function hintOf(p: number, hint: string, date: string, known: Set<string> = new Set()): { v: string; n?: string } | null | undefined {
  if (hint === 'last') return { v: initialOf(p) };
  if (hint === 'first') { const w = nameWords(p); return w.length > 1 ? { v: fold(w[0]).replace(/[^A-Z]/g, '').charAt(0) } : { v: '', n: '' }; }
  const clubs = mainClubs(p);
  if (!clubs.length) return undefined;
  let q: string | undefined;
  if (hint === 'club1') {
    if (known.has(clubs[0])) return null;
    q = clubs[0];
  } else if (hint === 'club3') {
    const rest = clubs.slice(1).filter((c) => !known.has(c));
    if (!rest.length) return null;
    const pool = rest.slice(0, 2);
    q = pool[Math.floor(rng('hint:' + date)() * pool.length)];
  } else return undefined;
  return { v: q, n: clubLabel(q) };
}

export function reveal(p: number): MysteryReveal {
  const pl = data.players[p];
  const clubs = playerStints(p)
    .map(([, club, s, e]) => ({ n: data.clubs[club].nf ?? data.clubs[club].n, ...(s >= 0 ? { from: s, to: lastSeason(p, s, e) } : {}) }))
    .sort((a, b) => (a.from ?? 0) - (b.from ?? 0));
  // Merge back-to-back stints at the same club.
  const merged: MysteryReveal['clubs'] = [];
  for (const c of clubs) {
    const prev = merged[merged.length - 1];
    if (prev && prev.n === c.n && prev.to !== undefined && c.from !== undefined && c.from <= prev.to + 1) prev.to = Math.max(prev.to, c.to!);
    else merged.push({ ...c });
  }
  for (const c of merged) if (c.to !== undefined) c.to += 1; // seasons -> calendar years (2015-16 ends in 2016)
  const e = extraOf(p);
  const name = (q: string) => { const i = clubIndex(q); return i !== undefined ? data.clubs[i].nf ?? data.clubs[i].n : extra.clubs[q]?.n ?? q; };
  // Whole career when known (calendar years, as on Wikidata), else the big-5 seasons.
  const full: MysteryReveal['clubs'] = [];
  for (const [q, from, to] of e?.s ?? []) {
    const prev = full[full.length - 1];
    if (prev && prev.n === name(q)) { if (to !== null) prev.to = Math.max(prev.to ?? to, to); else delete prev.to; continue; }
    full.push({ n: name(q), c: clubCountry(q), ...(from !== null ? { from } : {}), ...(to !== null ? { to } : {}) });
  }
  return {
    q: pl.q, n: pl.n, ...(pl.b ? { b: pl.b } : {}), ...(pl.c?.[0] ? { c: pl.c[0] } : {}), ...(pl.p?.[0] ? { p: pl.p[0] } : {}),
    clubs: full.length ? full : merged,
    ...(e?.b ? { born: { n: e.b.n, c: e.b.c } } : {}),
    ...(e?.y?.length ? { youth: e.y.map(name) } : {}),
  };
}
