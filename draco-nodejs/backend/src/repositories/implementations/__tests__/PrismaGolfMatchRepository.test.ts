import { describe, expect, it, vi } from 'vitest';
import { partialPrismaMock } from '../../../test-utils/partialMock.js';
import { PrismaGolfMatchRepository } from '../PrismaGolfMatchRepository.js';

const matchData = {
  team1: 1n,
  team2: 2n,
  leagueid: 3n,
  matchdate: new Date('2027-01-15T18:00:00Z'),
  matchstatus: 0,
  matchtype: 0,
  comment: '',
};

describe('PrismaGolfMatchRepository.create', () => {
  it.each([
    { weeknumber: 5, expected: 5 },
    { weeknumber: null, expected: null },
    { weeknumber: undefined, expected: null },
  ])('persists week number $weeknumber as $expected', async ({ weeknumber, expected }) => {
    const create = vi.fn().mockResolvedValue({ id: 10n });
    const repository = new PrismaGolfMatchRepository(partialPrismaMock({ golfmatch: { create } }));

    await repository.create({ ...matchData, weeknumber });

    expect(create).toHaveBeenCalledWith({
      data: { ...matchData, courseid: null, teeid: null, weeknumber: expected },
    });
  });
});
