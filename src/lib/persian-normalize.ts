const DIACRITICS_RE = /[\u064B-\u065F\u0670\u06D6-\u06ED]/g;
const TATWEEL_RE = /\u0640/g;
const PUNCT_OR_ZWNJ_RE = /[\u200C\u200D\u200E\u200F.,/#!$%^&*;:{}=\-_`~()\[\]"'«»؟،؛+|\\<>]/g;

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹';
const ARABIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';

export function normalizeSearchText(raw: string): string {
  if (!raw) return '';
  let s = raw.normalize('NFKC').toLowerCase();
  s = s.replace(DIACRITICS_RE, '').replace(TATWEEL_RE, '');
  s = s
    .replace(/[\u064A\u0649\u06D2]/g, 'ی')
    .replace(/\u0643/g, 'ک')
    .replace(/[\u0629\u06C0]/g, 'ه')
    .replace(/[\u0623\u0625\u0622\u0671]/g, 'ا');

  let out = '';
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    const pIdx = PERSIAN_DIGITS.indexOf(ch);
    if (pIdx !== -1) {
      out += String(pIdx);
      continue;
    }
    const aIdx = ARABIC_DIGITS.indexOf(ch);
    if (aIdx !== -1) {
      out += String(aIdx);
      continue;
    }
    out += ch;
  }

  out = out.replace(PUNCT_OR_ZWNJ_RE, ' ');
  out = out.replace(/\s+/g, ' ').trim();
  return out;
}

export function compactSearchText(raw: string): string {
  return normalizeSearchText(raw).replace(/\s+/g, '');
}

export function boundedLevenshtein(a: string, b: string, maxDist = 2): number {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > maxDist) return maxDist + 1;
  if (la === 0) return lb <= maxDist ? lb : maxDist + 1;
  if (lb === 0) return la <= maxDist ? la : maxDist + 1;

  let prev = new Array<number>(lb + 1);
  let curr = new Array<number>(lb + 1);
  for (let j = 0; j <= lb; j++) prev[j] = j;

  for (let i = 1; i <= la; i++) {
    curr[0] = i;
    let rowMin = curr[0];
    const ca = a.charCodeAt(i - 1);
    for (let j = 1; j <= lb; j++) {
      const cost = ca === b.charCodeAt(j - 1) ? 0 : 1;
      const val = Math.min(
        prev[j] + 1,
        curr[j - 1] + 1,
        prev[j - 1] + cost,
      );
      curr[j] = val;
      if (val < rowMin) rowMin = val;
    }
    if (rowMin > maxDist) return maxDist + 1;
    const tmp = prev;
    prev = curr;
    curr = tmp;
  }

  return prev[lb] <= maxDist ? prev[lb] : maxDist + 1;
}

export interface SearchableLocationItem {
  id: number;
  slug: string;
  official_name: string;
  pdf_code: string | null;
  grid_ref: string | null;
  aliases: string[];
}

export interface SearchScoreResult {
  score: number;
  matchedAlias: string | null;
  matchType: 'code' | 'official' | 'alias' | 'fuzzy';
}

export function scoreLocationMatch(
  rawQuery: string,
  loc: SearchableLocationItem,
): SearchScoreResult | null {
  const qNorm = normalizeSearchText(rawQuery);
  const qCompact = compactSearchText(rawQuery);
  if (!qNorm && !qCompact) return null;

  const codeNorm = loc.pdf_code ? normalizeSearchText(loc.pdf_code) : '';
  const nameNorm = normalizeSearchText(loc.official_name);
  const nameCompact = compactSearchText(loc.official_name);

  if (codeNorm) {
    if (codeNorm === qNorm || codeNorm === qCompact) {
      return { score: 1000, matchedAlias: null, matchType: 'code' };
    }
    if (codeNorm.startsWith(qNorm) || (qCompact && codeNorm.startsWith(qCompact))) {
      return { score: 900 - (codeNorm.length - qNorm.length), matchedAlias: null, matchType: 'code' };
    }
    if (qNorm.length >= 2 && codeNorm.includes(qNorm)) {
      return { score: 780, matchedAlias: null, matchType: 'code' };
    }
  }

  let bestScore = 0;
  let matchedAlias: string | null = null;
  let matchType: SearchScoreResult['matchType'] = 'official';

  if (nameNorm === qNorm || (qCompact && nameCompact === qCompact)) {
    bestScore = 880;
    matchType = 'official';
  } else if (nameNorm.startsWith(qNorm) || (qCompact && nameCompact.startsWith(qCompact))) {
    bestScore = 820;
    matchType = 'official';
  } else if (
    nameNorm.split(' ').some((w) => w.startsWith(qNorm)) ||
    nameNorm.includes(qNorm) ||
    (qCompact && nameCompact.includes(qCompact))
  ) {
    bestScore = 720;
    matchType = 'official';
  }

  for (const alias of loc.aliases) {
    const aNorm = normalizeSearchText(alias);
    const aCompact = compactSearchText(alias);
    let aliasScore = 0;
    if (aNorm === qNorm || (qCompact && aCompact === qCompact)) {
      aliasScore = 870;
    } else if (aNorm.startsWith(qNorm) || (qCompact && aCompact.startsWith(qCompact))) {
      aliasScore = 810;
    } else if (
      aNorm.split(' ').some((w) => w.startsWith(qNorm)) ||
      aNorm.includes(qNorm) ||
      (qCompact && aCompact.includes(qCompact))
    ) {
      aliasScore = 730;
    }
    if (aliasScore > bestScore) {
      bestScore = aliasScore;
      matchedAlias = alias;
      matchType = 'alias';
    }
  }

  if (bestScore === 0) {
    const qTokens = qNorm.split(' ').filter((t) => t.length >= 2);
    if (qTokens.length >= 2) {
      const nameWords = nameNorm.split(' ');
      const allInName = qTokens.every((qt) => nameWords.some((nw) => nw.includes(qt) || nw.startsWith(qt)));
      if (allInName) {
        bestScore = 690;
        matchType = 'official';
      }
      for (const alias of loc.aliases) {
        const aNorm = normalizeSearchText(alias);
        const aWords = aNorm.split(' ');
        const allInAlias = qTokens.every((qt) => aWords.some((aw) => aw.includes(qt) || aw.startsWith(qt)));
        if (allInAlias && 685 > bestScore) {
          bestScore = 685;
          matchedAlias = alias;
          matchType = 'alias';
        }
      }
    }
  }

  if (bestScore > 0) {
    return { score: bestScore, matchedAlias, matchType };
  }

  if (qCompact.length >= 3) {
    const maxDist = qCompact.length >= 6 ? 2 : 1;
    let bestDist = maxDist + 1;

    const nameWords = nameNorm.split(' ').filter((w) => w.length >= 3);
    for (const candidate of [nameCompact, ...nameWords]) {
      const d = boundedLevenshtein(qCompact, candidate, maxDist);
      if (d < bestDist) {
        bestDist = d;
        matchedAlias = null;
        matchType = 'fuzzy';
      }
    }

    for (const alias of loc.aliases) {
      const aNorm = normalizeSearchText(alias);
      const aCompact = compactSearchText(alias);
      const aliasWords = aNorm.split(' ').filter((w) => w.length >= 3);
      for (const candidate of [aCompact, ...aliasWords]) {
        const d = boundedLevenshtein(qCompact, candidate, maxDist);
        if (d < bestDist) {
          bestDist = d;
          matchedAlias = alias;
          matchType = 'fuzzy';
        }
      }
    }

    if (bestDist <= maxDist) {
      return { score: 500 - bestDist * 60, matchedAlias, matchType };
    }
  }

  return null;
}
