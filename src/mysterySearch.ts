// "Type your question": turns free text ("allemand", "Leverkusen", "plus de 30 ans", "a gagné l'Euro")
// into the ready-made yes/no questions it most likely means. Pure functions, no network.
import type { Continent, LeagueId, MysteryCmp, MysteryNum, MysteryQuestion, Position } from '../shared/types';

export interface SearchClub { q: string; names: string[] }
export interface SearchContext {
  clubs: SearchClub[];
  countries: string[]; // codes that can be asked about
  countryNames: (cc: string) => string[]; // in the UI language and English
  leagues: { id: LeagueId; names: string[] }[];
  firstSeason: number;
  currentSeason: number;
  templates: { id: string; label: string }[]; // builder templates, labels in the UI language
}
/** A suggestion: a full question, or a template to open in the builder. */
export type SearchHit = { q: MysteryQuestion } | { tpl: string };

export const fold = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[’']/g, ' ').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();

// Demonyms and other names (FR + EN, both genders), folded. The country's own name comes from Intl in the UI language and English.
const DEMONYMS: Record<string, string> = {
  FR: 'francais francaise french', DE: 'allemand allemande german allemagne', ES: 'espagnol espagnole spanish spaniard', IT: 'italien italienne italian',
  'GB-ENG': 'anglais anglaise english', 'GB-SCT': 'ecossais ecossaise scottish', 'GB-WLS': 'gallois galloise welsh', 'GB-NIR': 'nord irlandais northern irish',
  PT: 'portugais portugaise portuguese', BR: 'bresilien bresilienne brazilian', AR: 'argentin argentine argentinian argentinean', NL: 'neerlandais neerlandaise hollandais hollandaise dutch hollande',
  BE: 'belge belgian', HR: 'croate croatian', RS: 'serbe serbian', PL: 'polonais polonaise polish', SE: 'suedois suedoise swedish', DK: 'danois danoise danish',
  NO: 'norvegien norvegienne norwegian', CH: 'suisse swiss', AT: 'autrichien autrichienne austrian', UY: 'uruguayen uruguayenne uruguayan', CO: 'colombien colombienne colombian',
  CL: 'chilien chilienne chilean', MX: 'mexicain mexicaine mexican', US: 'americain americaine american usa etats unis', SN: 'senegalais senegalaise senegalese',
  CI: 'ivoirien ivoirienne ivorian', CM: 'camerounais camerounaise cameroonian', NG: 'nigerian nigeriane nigerien', GH: 'ghaneen ghaneenne ghanaian', MA: 'marocain marocaine moroccan',
  DZ: 'algerien algerienne algerian', TN: 'tunisien tunisienne tunisian', EG: 'egyptien egyptienne egyptian', ML: 'malien malienne malian', JP: 'japonais japonaise japanese',
  KR: 'coreen coreenne korean coree du sud', AU: 'australien australienne australian', TR: 'turc turque turkish', GR: 'grec grecque greek', RU: 'russe russian',
  UA: 'ukrainien ukrainienne ukrainian', CZ: 'tcheque czech', SK: 'slovaque slovak', SI: 'slovene slovenian', BA: 'bosnien bosnienne bosnian', ME: 'montenegrin montenegrine montenegrin',
  AL: 'albanais albanaise albanian', IE: 'irlandais irlandaise irish', IS: 'islandais islandaise icelandic', FI: 'finlandais finlandaise finnish', HU: 'hongrois hongroise hungarian',
  RO: 'roumain roumaine romanian', BG: 'bulgare bulgarian', GE: 'georgien georgienne georgian', PY: 'paraguayen paraguayenne paraguayan', PE: 'peruvien peruvienne peruvian',
  EC: 'equatorien equatorienne ecuadorian', VE: 'venezuelien venezuelienne venezuelan', CA: 'canadien canadienne canadian', SA: 'saoudien saoudienne saudi arabie saoudite',
  QA: 'qatari qatarien', AE: 'emirati emirats', CN: 'chinois chinoise chinese', GB: 'britannique british royaume uni uk', MC: 'monegasque monaco',
  GN: 'guineen guineenne guinean', GA: 'gabonais gabonaise gabonese', CD: 'congolais congolaise congolese', KE: 'kenyan', ZA: 'sud africain south african', JM: 'jamaicain jamaican',
};
const CONTINENT_WORDS: Record<Continent, string> = {
  EU: 'europe europeen europeenne european', AF: 'afrique africain africaine african africa', SA: 'amerique du sud sud americain sud americaine south america south american',
  NA: 'amerique du nord amerique centrale nord americain north america central america concacaf', AS: 'asie asiatique asia asian', OC: 'oceanie oceania oceanian',
};
const POSITION_WORDS: Record<Position, string> = {
  GK: 'gardien goal gardien de but goalkeeper keeper portier', DF: 'defenseur defense defender back lateral central arriere',
  MF: 'milieu midfielder milieu de terrain meneur', FW: 'attaquant avant centre buteur striker forward ailier winger',
};
const has = (text: string, words: string) => words.split(' ').some((w) => w.length >= 3 && new RegExp(`\\b${w}\\b`).test(text));
const hasPhrase = (text: string, phrase: string) => new RegExp(`\\b${phrase}\\b`).test(text);

/** Comparison from the words around a number. */
function cmpOf(text: string, yearLike: boolean): MysteryCmp {
  if (/\b(plus de|plus que|more than|over|older|au dessus|superieur|apres|after|since|depuis)\b|>/.test(text)) return 'gt';
  if (/\b(moins de|moins que|less than|fewer|under|younger|en dessous|inferieur|avant|before)\b|</.test(text)) return 'lt';
  if (yearLike && /\b(avant|before)\b/.test(text)) return 'lt';
  return 'eq';
}

export function searchQuestions(raw: string, ctx: SearchContext): SearchHit[] {
  const text = fold(raw);
  if (text.length < 2) return [];
  const hits: SearchHit[] = [];
  const push = (h: SearchHit) => { const k = JSON.stringify(h); if (!hits.some((x) => JSON.stringify(x) === k)) hits.push(h); };
  const won = /\b(gagne|gagner|remporte|vainqueur|won|win|winner|champion)\b/.test(text);
  const born = /\b(ne|nee) (en|a|au|aux|dans|le|sur)\b|\b(naissance|born|birth)\b/.test(text);
  const trained = /\b(forme|formation|centre de formation|academie|youth|academy|trained)\b/.test(text);
  const now = /\b(actuellement|maintenant|aujourd hui|now|currently|today|actuel)\b/.test(text);

  // Numbers: age, birth year, height, caps, clubs, titles, World Cups, seasons.
  const num = text.match(/\b(\d{1,4})\b/);
  const metres = text.match(/\b1 ?m ?(\d{2})\b/);
  if (metres) push({ q: { k: 'num', f: 'height', op: cmpOf(text, false), v: 100 + +metres[1] } });
  if (num) {
    const v = +num[1];
    const add = (f: MysteryNum, yearLike = false) => push({ q: { k: 'num', f, op: cmpOf(text, yearLike), v } });
    if (v >= 1950 && v <= 2030) {
      if (born || /\b(annee|year)\b/.test(text)) add('birthYear', true);
      if (/\b(debut|premiere saison|first season)\b/.test(text) && v >= ctx.firstSeason) add('debut', true);
      if (/\b(coupe du monde|world cup|mondial|euro|copa)\b/.test(text)) {
        const v2 = /\b(coupe du monde|world cup|mondial)\b/.test(text) ? 'WC' : /\beuro\b/.test(text) ? 'EU' : 'CA';
        push({ q: { k: 'tournament', v: v2, year: v, ...(won ? { won: true } : {}) } });
      }
      if (v >= ctx.firstSeason && v <= ctx.currentSeason) push({ q: { k: 'season', v } });
      if (!born) add('birthYear', true);
    } else if (v >= 150 && v <= 215) add('height');
    else if (v <= 120) {
      if (/\b(ans|age|years|old|vieux|jeune)\b/.test(text) || (v >= 16 && v <= 45 && !/\b(selection|cap|club|titre|title|saison|season|coupe|cup|match)/.test(text))) add('age');
      if (/\b(selection|selections|cap|caps)\b/.test(text)) add('caps');
      if (/\bclubs?\b/.test(text)) { add('allClubs'); add('clubs'); }
      if (/\b(pays|countries)\b/.test(text)) add('allCountries');
      if (/\b(titre|titres|title|titles)\b/.test(text)) add('titles');
      if (/\b(saison|saisons|season|seasons)\b/.test(text)) add('seasons');
      if (/\b(coupe du monde|coupes du monde|world cup|world cups|mondial)\b/.test(text)) add('worldCups');
      if (/\b(ligue des champions|champions league|c1)\b/.test(text)) add(won ? 'uclWins' : 'uclSeasons');
      if (/\b(ballon d or|ballon dor)\b/.test(text)) add('ballonDorTimes');
    }
  }

  // Clubs: every club whose name contains the typed words.
  const words = text.split(' ').filter((w) => w.length >= 3 && !/^\d+$/.test(w));
  const clubHits = ctx.clubs
    .map((c) => ({ c, score: Math.max(...c.names.map((n) => { const f = fold(n); return f === text ? 3 : words.some((w) => new RegExp(`\\b${w}`).test(f)) ? (f.includes(text) ? 2 : 1) : 0; })) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
  for (const { c } of clubHits) {
    if (trained) push({ q: { k: 'youthClub', v: c.q } });
    if (now) push({ q: { k: 'nowClub', v: c.q } });
    push({ q: { k: 'club', v: c.q } });
    if (!trained) push({ q: { k: 'youthClub', v: c.q } });
    if (!now) push({ q: { k: 'nowClub', v: c.q } });
  }

  // Leagues.
  for (const l of ctx.leagues) {
    if (!l.names.some((n) => hasPhrase(text, fold(n)))) continue;
    if (/\b(meilleur buteur|top scorer|soulier)\b/.test(text)) push({ q: { k: 'topScorer', v: l.id } });
    if (won) push({ q: { k: 'champion', v: l.id } });
    if (now) push({ q: { k: 'nowLeague', v: l.id } });
    push({ q: { k: 'league', v: l.id } });
    if (!now) push({ q: { k: 'nowLeague', v: l.id } });
    push({ q: { k: 'clubNowIn', v: l.id } });
  }

  // Countries (names in the UI language, English names, demonyms).
  for (const cc of ctx.countries) {
    const names = ctx.countryNames(cc).map(fold).filter(Boolean);
    const demonym = DEMONYMS[cc] && has(text, fold(DEMONYMS[cc]));
    const named = names.some((n) => n.length >= 3 && hasPhrase(text, n));
    if (!demonym && !named) continue;
    if (born) push({ q: { k: 'bornCountry', v: cc } });
    if (trained) push({ q: { k: 'youthCountry', v: cc } });
    if (now) push({ q: { k: 'nowCountry', v: cc } });
    push({ q: { k: 'nation', v: cc } });
    push({ q: { k: 'playedCountry', v: cc } });
    push({ q: { k: 'citizen', v: cc } });
    if (!born) push({ q: { k: 'bornCountry', v: cc } });
  }
  for (const [c, w] of Object.entries(CONTINENT_WORDS) as [Continent, string][]) {
    if (!has(text, w) && !w.split(' ').some((x) => x.includes(' ') && hasPhrase(text, x))) continue;
    if (born) push({ q: { k: 'bornContinent', v: c } });
    push({ q: { k: 'continent', v: c } });
    push({ q: { k: 'playedContinent', v: c } });
    if (!born) push({ q: { k: 'bornContinent', v: c } });
  }
  for (const [p, w] of Object.entries(POSITION_WORDS) as [Position, string][]) if (has(text, w)) push({ q: { k: 'position', v: p } });
  if (/\b(plusieurs postes|polyvalent|several positions)\b/.test(text)) push({ q: { k: 'multiPos' } });

  // Tournaments and honours.
  const tour = /\b(coupe du monde|world cup|mondial)\b/.test(text) ? 'WC' : /\beuro\b/.test(text) ? 'EU' : /\b(copa|copa america)\b/.test(text) ? 'CA' : null;
  if (tour) push({ q: { k: 'tournament', v: tour, ...(won ? { won: true } : {}) } });
  if (/\b(grande competition|grandes competitions|big tournament|tournoi)\b/.test(text)) push({ q: { k: 'anyTournament', ...(won ? { won: true } : {}) } });
  if (/\b(ligue des champions|champions league|c1|ldc)\b/.test(text)) { push({ q: { k: 'ucl', v: won ? 'won' : 'played' } }); push({ q: { k: 'ucl', v: won ? 'played' : 'won' } }); }
  if (/\b(ballon d or|ballon dor)\b/.test(text)) push({ q: { k: 'ballonDor' } });
  if (/\b(meilleur buteur|top scorer|soulier)\b/.test(text)) push({ q: { k: 'topScorer' } });
  if (/\b(champion|titre|title)\b/.test(text) && !hits.some((h) => 'q' in h && h.q.k === 'champion')) push({ q: { k: 'champion' } });

  // Career facts.
  if (/\b(retraite|retire|retired|en activite|actif|active|still playing|joue encore|arrete)\b/.test(text)) push({ q: { k: 'active' } });
  if (/\b(international|selectionne|selection|equipe nationale|national team|capped)\b/.test(text) && !num) push({ q: { k: 'international' } });
  if (/\b(binational|double nationalite|deux nationalites|plusieurs nationalites|dual|several nationalities)\b/.test(text)) push({ q: { k: 'dual' } });
  if (/\b(etranger|abroad)\b/.test(text)) push({ q: { k: 'abroad' } });
  if (/\b(son pays|chez lui|his country|home country)\b/.test(text)) { push({ q: { k: 'home' } }); push({ q: { k: 'bornHome' } }); push({ q: { k: 'youthHome' } }); }
  if (/\b(revenu|retour|returned|came back|come back)\b/.test(text)) push({ q: { k: 'returned' } });
  if (/\b(deuxieme division|2e division|d2|ligue 2|championship|serie b|segunda|2 bundesliga|second division|division inferieure)\b/.test(text)) push({ q: { k: 'lowerDiv' } });
  if (/\b(un seul nom|mononyme|single name|one name)\b/.test(text)) push({ q: { k: 'mononym' } });
  if (/\b(coequipier|teammate|joue avec|played with)\b/.test(text)) push({ tpl: 'teammate' });
  if (/\b(taille|grand|petit|tall|short|height|mesure)\b/.test(text) && !hits.some((h) => 'q' in h && h.q.k === 'num' && h.q.f === 'height')) push({ tpl: 'height' });
  if (/\b(age|vieux|jeune|old|young)\b/.test(text) && !hits.some((h) => 'q' in h && h.q.k === 'num' && h.q.f === 'age')) push({ tpl: 'age' });

  // Last resort: builder templates whose label shares a word with the text.
  if (hits.length < 6) {
    const long = words.filter((w) => w.length >= 4);
    for (const t of ctx.templates) if (long.some((w) => fold(t.label).split(' ').some((x) => x.startsWith(w)))) push({ tpl: t.id });
  }
  return hits.slice(0, 6);
}
