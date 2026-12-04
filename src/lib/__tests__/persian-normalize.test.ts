import { describe, it, expect } from 'vitest';
import {
  normalizeSearchText,
  compactSearchText,
  boundedLevenshtein,
  scoreLocationMatch,
} from '../persian-normalize';

describe('persian-normalize', () => {
  it('normalizes Arabic letters, diacritics, tatweel, digits, and ZWNJ', () => {
    expect(normalizeSearchText('كـتـابـخـانـه\u200cمركزي')).toBe('کتابخانه مرکزی');
    expect(normalizeSearchText('أدب و إداره و آزمایشگاه')).toBe('ادب و اداره و ازمایشگاه');
    expect(normalizeSearchText('سلف ۱۲ و ١٣')).toBe('سلف 12 و 13');
    expect(normalizeSearchText('  Room   12  ')).toBe('room 12');
    expect(normalizeSearchText('می‌خواهم')).toBe('می خواهم');
    expect(normalizeSearchText('\u200c\u200c   ')).toBe('');
  });

  it('produces spaceless compact variant', () => {
    expect(compactSearchText('شریف\u200cنت')).toBe('شریفنت');
    expect(compactSearchText('شریف نت')).toBe('شریفنت');
    expect(compactSearchText('  کتابخانه  مرکزی ')).toBe('کتابخانهمرکزی');
  });

  it('computes bounded Levenshtein accurately', () => {
    expect(boundedLevenshtein('کامپیوتر', 'کامیپوتر', 2)).toBe(2);
    expect(boundedLevenshtein('سلام', 'سلام', 2)).toBe(0);
    expect(boundedLevenshtein('abc', 'abcdefg', 2)).toBe(3); // > maxDist returns maxDist + 1
  });

  it('prioritizes short codes, normalized aliases, and fuzzy matches', () => {
    const cmp = {
      id: 1,
      slug: 'cmp',
      official_name: 'دانشکده مهندسی کامپیوتر',
      pdf_code: 'CMP',
      grid_ref: 'C2',
      aliases: ['کامپیوتر قدیم'],
    };

    const codeMatch = scoreLocationMatch('cmp', cmp);
    expect(codeMatch?.matchType).toBe('code');
    expect(codeMatch?.score).toBe(1000);

    const arabicMatch = scoreLocationMatch('دانشكده كامپيوتر', cmp);
    expect(arabicMatch).not.toBeNull();

    const aliasMatch = scoreLocationMatch('کامپیوتر قدیم', cmp);
    expect(aliasMatch?.matchedAlias).toBe('کامپیوتر قدیم');
    expect(aliasMatch?.matchType).toBe('alias');

    const fuzzyMatch = scoreLocationMatch('کامیپوتر', cmp);
    expect(fuzzyMatch).not.toBeNull();
  });
});
