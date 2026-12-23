import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ExternalCourseSearchResultSchema } from '@draco/shared-schemas';
import { golfCourseApiConfig } from '../../config/golfCourseApi.js';
import { ServiceFactory } from '../serviceFactory.js';

const identity = {
  id: 'ac7g8bkd',
  club_name: 'Diamond Ridge Golf Club',
  course_name: 'Woodlands',
  location: {
    address: '2309 Ridge Rd, Windsor Mill, MD 21244, USA',
    city: 'Woodlawn',
    state: 'MD',
    country: 'United States',
  },
};

const buildHoles = (count: number) =>
  Array.from({ length: count }, (_, index) => ({
    par: index === 0 ? 5 : 4,
    yardage: 300 + index,
    handicap: index + 1,
  }));

describe('ExternalCourseSearchService', () => {
  const service = ServiceFactory.getExternalCourseSearchService();
  const fetchMock = vi.fn<typeof fetch>();
  const originalApiKey = golfCourseApiConfig.apiKey;

  beforeEach(() => {
    golfCourseApiConfig.apiKey = 'test-key';
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
  });

  afterEach(() => {
    golfCourseApiConfig.apiKey = originalApiKey;
    vi.unstubAllGlobals();
  });

  it('maps search summaries whose tees are counts and leaves the hole count unknown', async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        courses: [
          { ...identity, tees: { female: 2, male: 6 } },
          { ...identity, id: '6q3gjd6x', tees: { female: 3 } },
          { id: 'bare1234', club_name: 'Bare Club', course_name: '' },
        ],
      }),
    );

    const results = await service.searchCourses({ query: 'Woodlands' });

    expect(results).toEqual([
      {
        externalId: 'ac7g8bkd',
        name: 'Woodlands',
        city: 'Woodlawn',
        state: 'MD',
        country: 'United States',
        numberOfHoles: null,
      },
      expect.objectContaining({ externalId: '6q3gjd6x', numberOfHoles: null }),
      {
        externalId: 'bare1234',
        name: 'Bare Club',
        city: null,
        state: null,
        country: null,
        numberOfHoles: null,
      },
    ]);
    expect(() => ExternalCourseSearchResultSchema.array().parse(results)).not.toThrow();
    expect(String(fetchMock.mock.calls[0][0])).toContain('/v1/search?search_query=Woodlands');
  });

  it('reads the hole count and tee data from course details', async () => {
    fetchMock.mockResolvedValue(
      Response.json({
        course: {
          ...identity,
          tees: {
            male: [
              {
                tee_name: 'Blue',
                course_rating: 35.1,
                slope_rating: 120,
                number_of_holes: 9,
                holes: buildHoles(9),
              },
            ],
          },
        },
      }),
    );

    const details = await service.getCourseDetails('ac7g8bkd');

    expect(details.externalId).toBe('ac7g8bkd');
    expect(details.numberOfHoles).toBe(9);
    expect(details.mensPar).toEqual([5, 4, 4, 4, 4, 4, 4, 4, 4]);
    expect(details.tees).toHaveLength(1);
    expect(details.tees[0]).toMatchObject({ teeName: 'Blue', mensRating: 35.1, mensSlope: 120 });
    expect(details.tees[0].distances).toEqual([300, 301, 302, 303, 304, 305, 306, 307, 308]);
  });
});
