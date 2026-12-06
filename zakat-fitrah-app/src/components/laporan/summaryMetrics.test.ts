import { describe, expect, it } from 'vitest';
import { changeSince, summarizeCategories } from './summaryMetrics';

describe('report summary metrics', () => {
  it('aggregates contributions before calculating shares', () => {
    expect(summarizeCategories([
      { kategori: 'Fitrah', jumlah: 80 },
      { kategori: 'Fidyah', jumlah: 20 },
      { kategori: 'Fitrah', jumlah: 100 },
    ])).toEqual([
      { kategori: 'Fitrah', amount: 180, share: 90 },
      { kategori: 'Fidyah', amount: 20, share: 10 },
    ]);
  });
  it('does not invent a percentage with a zero denominator or negative categories', () => {
    expect(summarizeCategories([{ kategori: 'Fitrah', jumlah: 0 }])[0].share).toBeNull();
    expect(summarizeCategories([{ kategori: 'Fitrah', jumlah: 100 }, { kategori: 'Koreksi', jumlah: -20 }]).every(row => row.share === null)).toBe(true);
    expect(changeSince(0, 100)).toBeNull();
    expect(changeSince(-10, 100)).toBeNull();
    expect(changeSince(100, 125)).toBe(25);
    expect(changeSince(100, 50)).toBe(-50);
  });
});
