import type { ExternalCourseSearchResultType } from '@draco/shared-schemas';

type CourseSearchSummary = Pick<
  ExternalCourseSearchResultType,
  'city' | 'state' | 'country' | 'numberOfHoles'
>;

export const formatCourseSearchSummary = ({
  city,
  state,
  country,
  numberOfHoles,
}: CourseSearchSummary): string => {
  const location = [city, state, country].filter(Boolean).join(', ') || 'Location not available';
  return numberOfHoles === null ? location : `${location} · ${numberOfHoles} holes`;
};
