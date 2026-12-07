import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DataSources from '../DataSources';

describe('the Data Sources page', () => {
  it('says how to cite a page, after the sources', () => {
    render(<MemoryRouter><DataSources /></MemoryRouter>);
    expect(screen.getAllByRole('heading', { level: 2 }).map(heading => heading.textContent?.trim())).toEqual(['Sources', 'How to Cite']);
    expect(screen.getByText(/NH Education Facts\. “\[Page title\]\.” \[Page address\]\. Accessed \[date\]\./)).toBeInTheDocument();
    expect(screen.getByText(/For example: NH Education Facts\. “Financials – Concord School District\.”/)).toHaveTextContent(/Accessed \w+ \d{1,2}, \d{4}\./);
    expect(screen.queryByText(/original source/)).not.toBeInTheDocument();
  });

  it('lists every dataset the site loads, A to Z, each with where it came from', () => {
    render(<MemoryRouter><DataSources /></MemoryRouter>);
    // Each source's title, leaving out its "Original Source:" and "Loaded From:" labels
    const titles = screen.getAllByRole('heading', { level: 6 }).map(heading => heading.textContent?.trim() ?? '')
      .filter(title => !['Original Source:', 'Loaded From:'].includes(title));
    // The datasets in backend DATA_SOURCES.md, by the names used here (private school tuition shows on its schools' pages)
    expect(titles).toEqual(expect.arrayContaining([
      'Adequacy Aid Calculation', 'American Community Survey', 'Child Care Programs', 'EFA Payments and Students By Provider',
      'NAEP Equivalents of State Proficiency Standards', 'Private School Enrollment By Grade', 'Private School Form 990 Filings',
      'Private School Restraints and Seclusions', 'Private School Survey', 'Property Tax Rates By Town', 'Question 2 Ballot Results',
      'Special Education Aid', 'State Revenue By Source',
    ]));
    expect(titles).toHaveLength(42);
    // In order, but for the state's average class size, kept with the district and school ones
    const sorted = titles.filter(title => title !== 'State Average Class Size');
    expect(sorted).toEqual([...sorted].sort((a, b) => a.replace(/:/g, '').localeCompare(b.replace(/:/g, ''))));
    expect(screen.getAllByText('Original Source:')).toHaveLength(42);
  });

  it("says which years are missing, and why", () => {
    render(<MemoryRouter><DataSources /></MemoryRouter>);
    expect(screen.getByText(/the 2011-2012 and 2012-2013 reports list every town with no students/)).toBeInTheDocument();
    expect(screen.getByText('Loaded through 2024-2025.')).toBeInTheDocument();
    expect(screen.queryByText(/Private schools on the list are not shown/)).not.toBeInTheDocument();
  });
});
