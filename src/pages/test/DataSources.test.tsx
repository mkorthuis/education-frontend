import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DataSources from '../DataSources';

describe('the Data Sources page', () => {
  it('says how to cite a page, before the sources', () => {
    render(<MemoryRouter><DataSources /></MemoryRouter>);
    expect(screen.getAllByRole('heading', { level: 2 }).map(heading => heading.textContent?.trim())).toEqual(['How to Cite', 'Sources']);
    expect(screen.getByText(/NH Education Facts\. “\[Page title\]\.” \[Page address\]\. Accessed \[date\]\./)).toBeInTheDocument();
    expect(screen.getByText(/For example: NH Education Facts\. “Financials – Concord School District\.”/)).toHaveTextContent(/Accessed \w+ \d{1,2}, \d{4}\./);
    expect(screen.queryByText(/original source/)).not.toBeInTheDocument();
  });
});
