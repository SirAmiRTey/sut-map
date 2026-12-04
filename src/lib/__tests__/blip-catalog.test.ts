import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { BLIP_ICONS, BLIP_CATEGORIES, LEONIDA_SWATCHES, BLIP_ICON_KEYS } from '../blip-catalog';

describe('blip-catalog', () => {
  it('defines 49 authentic GTA radar blips across 6 categories and 8 Leonida swatches', () => {
    expect(BLIP_ICONS).toHaveLength(49);
    expect(BLIP_ICON_KEYS).toHaveLength(49);
    expect(BLIP_CATEGORIES).toHaveLength(6);
    expect(LEONIDA_SWATCHES).toHaveLength(8);

    const keys = new Set(BLIP_ICONS.map((b) => b.key));
    expect(keys.size).toBe(49);

    const catIds = new Set(BLIP_CATEGORIES.map((c) => c.id));
    for (const icon of BLIP_ICONS) {
      expect(catIds.has(icon.category)).toBe(true);
      expect(LEONIDA_SWATCHES).toContain(icon.defaultColor);
      expect(icon.gtaSpriteName.length).toBeGreaterThan(3);

      if (icon.key !== 'mission_letter') {
        const fillPath = path.resolve(process.cwd(), 'public/blips/fill', `${icon.key}.png`);
        const outPath = path.resolve(process.cwd(), 'public/blips/outline', `${icon.key}.png`);
        expect(fs.existsSync(fillPath), `Missing fill PNG for ${icon.key}`).toBe(true);
        expect(fs.existsSync(outPath), `Missing outline PNG for ${icon.key}`).toBe(true);
      }
    }
  });
});
