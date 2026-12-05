// The addresses and phone numbers the contact pages show, as text. Plain functions: the pages and the
// pages written at build time (src/seo) both use them.

export interface SauContact {
  address1?: string | null;
  address2?: string | null;
  town?: string | null;
  state?: string | null;
  zip?: string | null;
}

export interface SchoolContact {
  address1?: string | null;
  address2?: string | null;
  city?: string | null;
  state?: string | null;
  zip?: string | null;
}

/** "38 LIBERTY ST, CONCORD, NH, 03301-2934" */
export const sauAddress = (sau: SauContact | null | undefined): string => {
  const parts = sau ? [sau.address1, sau.address2, sau.town, sau.state, sau.zip].filter(Boolean) : [];
  return parts.length > 0 ? parts.join(', ') : 'SAU Address information not available';
};

/** The state lists most SAU numbers without the area code: "225-0811" is 603-225-0811 */
export const sauPhone = (phone: string | null | undefined): string => {
  if (!phone) return 'SAU phone information not available';
  return phone.length === 8 && phone.includes('-') ? `603-${phone}` : phone;
};

/** A school's address a line at a time: street, suite, then "Concord, NH 03301"; none when the state lists none */
export const schoolAddressLines = (school: SchoolContact): string[] => {
  if (![school.address1, school.address2, school.city, school.state, school.zip].some(Boolean)) return [];
  const place = school.city || school.state || school.zip
    ? `${school.city ?? ''}${school.city && school.state ? ', ' : ''}${school.state ?? ''} ${school.zip ?? ''}`
    : null;
  return [school.address1, school.address2, place].filter((line): line is string => Boolean(line));
};
