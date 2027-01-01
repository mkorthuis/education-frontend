/**
 * Districts that report other staff's benefits on the Central line (2800), and the first report year that does: there,
 * benefits are several times the line's salaries. Everyone else counts them with teaching and the other lines. Found by
 * reading every district's DOE-25 from 2015-16 to 2025-26; check again when a new year's are loaded.
 */
const BENEFITS_APART: Record<number, number> = {
  113: 2024, // Conway
  269: 2016, // Inter-Lakes Cooperative
  582: 2026, // Winnisquam Regional
};

/** Whether a district's report for a fiscal year has other staff's benefits on the Central line */
export const reportsBenefitsApart = (districtId: number | undefined, year: number): boolean =>
  districtId !== undefined && year >= (BENEFITS_APART[districtId] ?? Infinity);
