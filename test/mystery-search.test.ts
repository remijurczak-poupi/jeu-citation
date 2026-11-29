import { describe, expect, it } from 'vitest';
import { searchQuestions, type SearchContext } from '../src/mysterySearch';

const ctx: SearchContext = {
  clubs: [{ q: 'Q104761', names: ['Bayer 04 Leverkusen'] }, { q: 'Q132885', names: ['Olympique de Marseille'] }, { q: 'Q8682', names: ['Real Madrid Club de Fútbol', 'Real Madrid CF'] }],
  countries: ['FR', 'DE', 'BR', 'PT', 'SA'],
  countryNames: (cc) => ({ FR: ['France'], DE: ['Allemagne', 'Germany'], BR: ['Brésil', 'Brazil'], PT: ['Portugal'], SA: ['Arabie saoudite', 'Saudi Arabia'] })[cc]!,
  leagues: [{ id: 'BL', names: ['Bundesliga'] }, { id: 'L1', names: ['Ligue 1'] }, { id: 'PL', names: ['Premier League'] }],
  firstSeason: 2000, currentSeason: 2026,
  templates: [{ id: 'teammate', label: 'Coéquipier de…' }, { id: 'height', label: 'Taille' }],
};
const first = (t: string) => searchQuestions(t, ctx)[0];

describe('question search', () => {
  it('finds countries from demonyms and names', () => {
    expect(first('allemand')).toEqual({ q: { k: 'nation', v: 'DE' } });
    expect(first('est-il brésilien ?')).toEqual({ q: { k: 'nation', v: 'BR' } });
    expect(first('né en France')).toEqual({ q: { k: 'bornCountry', v: 'FR' } });
    expect(first('joue en Arabie saoudite actuellement')).toEqual({ q: { k: 'nowCountry', v: 'SA' } });
  });
  it('finds clubs and leagues', () => {
    expect(first('Leverkusen')).toEqual({ q: { k: 'club', v: 'Q104761' } });
    expect(first('formé à Marseille')).toEqual({ q: { k: 'youthClub', v: 'Q132885' } });
    expect(first('a-t-il joué en bundesliga')).toEqual({ q: { k: 'league', v: 'BL' } });
    expect(first('champion de Ligue 1')).toEqual({ q: { k: 'champion', v: 'L1' } });
  });
  it('reads numbers', () => {
    expect(first('plus de 30 ans')).toEqual({ q: { k: 'num', f: 'age', op: 'gt', v: 30 } });
    expect(first('né avant 1990')).toEqual({ q: { k: 'num', f: 'birthYear', op: 'lt', v: 1990 } });
    expect(first('mesure plus de 1m85')).toEqual({ q: { k: 'num', f: 'height', op: 'gt', v: 185 } });
    expect(first('plus de 50 sélections')).toEqual({ q: { k: 'num', f: 'caps', op: 'gt', v: 50 } });
  });
  it('reads honours and facts', () => {
    expect(first("a gagné l'Euro")).toEqual({ q: { k: 'tournament', v: 'EU', won: true } });
    expect(first('coupe du monde 2018')).toEqual({ q: { k: 'tournament', v: 'WC', year: 2018 } });
    expect(first('a gagné la ligue des champions')).toEqual({ q: { k: 'ucl', v: 'won' } });
    expect(first('gardien')).toEqual({ q: { k: 'position', v: 'GK' } });
    expect(first('est-il à la retraite')).toEqual({ q: { k: 'active' } });
    expect(first('africain')).toEqual({ q: { k: 'continent', v: 'AF' } });
    expect(first('coéquipier de Messi')).toEqual({ tpl: 'teammate' });
  });
});
