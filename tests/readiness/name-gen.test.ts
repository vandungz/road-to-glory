import { afterEach, expect, test, vi } from 'vitest';

vi.mock('@/lib/visual-random', () => ({ visualRandomInt: vi.fn() }));
import { visualRandomInt } from '@/lib/visual-random';
import { generateFictionalName } from '@/lib/name-gen';

const randomInt = vi.mocked(visualRandomInt);
afterEach(() => vi.resetAllMocks());

test('Vietnamese pool produces 1,200 distinct surname-first names with valid accents and lengths', () => {
  const names = new Set<string>();
  for (let first = 0; first < 60; first++) {
    for (let last = 0; last < 20; last++) {
      randomInt.mockReturnValueOnce(first).mockReturnValueOnce(last);
      const name = generateFictionalName('Vietnam');
      expect(randomInt).toHaveBeenNthCalledWith(1, 0, 59);
      expect(randomInt).toHaveBeenNthCalledWith(2, 0, 19);
      expect(name.split(' ')).toHaveLength(3);
      expect(name).toBe(name.normalize('NFC'));
      expect(name.length).toBeLessThanOrEqual(40);
      expect(name).toMatch(/^[\p{L} ]+$/u);
      names.add(name);
      randomInt.mockClear();
    }
  }
  expect(names.size).toBe(1_200);
  expect(names.has('Nguyễn Minh Anh')).toBe(true);
  expect(names.has('Mai Xuân Bách')).toBe(true);
});

test('other nationalities and unknown-nationality fallback keep given-name-first ordering', () => {
  randomInt.mockReturnValue(0);
  expect(generateFictionalName('England')).toBe('Harry Smith');
  expect(generateFictionalName('Unknown')).toBe('Harry Smith');
});
