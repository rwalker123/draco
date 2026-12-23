import { describe, expect, it } from 'vitest';
import { formatCourseSearchSummary } from '../golfCourseFormatters';

describe('formatCourseSearchSummary', () => {
  const location = { city: 'Woodlawn', state: 'MD', country: 'United States' };

  it('includes the hole count when known', () => {
    expect(formatCourseSearchSummary({ ...location, numberOfHoles: 9 })).toBe(
      'Woodlawn, MD, United States · 9 holes',
    );
  });

  it('omits the hole count when unknown', () => {
    expect(formatCourseSearchSummary({ ...location, numberOfHoles: null })).toBe(
      'Woodlawn, MD, United States',
    );
  });

  it('falls back when no location is available', () => {
    expect(
      formatCourseSearchSummary({ city: null, state: null, country: null, numberOfHoles: null }),
    ).toBe('Location not available');
  });
});
