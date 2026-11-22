import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import Contact from '../Contact';

const renderContact = () => render(<MemoryRouter><Contact /></MemoryRouter>);

describe('the Contact page', () => {
  it('gives the address, then the reasons to write, a mistake first', () => {
    renderContact();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Contact Us');
    expect(screen.getAllByRole('heading', { level: 2 }).map(heading => heading.textContent)).toEqual([
      'Report a mistake', 'Ask about the data', 'Suggest an idea', 'Help out',
    ]);
    expect(screen.getByRole('link', { name: 'webmaster@nhfacts.com' })).toHaveAttribute('href', 'mailto:webmaster@nhfacts.com');
    expect(screen.getByText('Report a mistake').nextSibling).toHaveTextContent(
      "I make mistakes. If a figure looks wrong, please email a correction with the page URL and what looks wrong. I'll check it against the source and correct any errors."
    );
  });

  it('fills in each email\'s subject, so messages can be sorted by why they were sent', () => {
    renderContact();
    expect(screen.getByRole('link', { name: 'email a correction' })).toHaveAttribute('href', 'mailto:webmaster@nhfacts.com?subject=Correction');
    expect(screen.getByRole('link', { name: 'email a question' })).toHaveAttribute('href', 'mailto:webmaster@nhfacts.com?subject=Question');
    expect(screen.getByRole('link', { name: 'Email a suggestion' })).toHaveAttribute('href', 'mailto:webmaster@nhfacts.com?subject=Suggestion');
    expect(screen.getByRole('link', { name: 'Email me' })).toHaveAttribute('href', 'mailto:webmaster@nhfacts.com?subject=Help');
  });

  it('points questions to the pages that may answer them first, not the FAQ yet', () => {
    renderContact();
    expect(screen.queryByRole('link', { name: 'FAQ' })).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Data Sources' })).toHaveAttribute('href', '/datasources');
    expect(screen.getByRole('link', { name: 'Ask a Question' })).toHaveAttribute('href', '/ask');
  });

  it('links the code on GitHub and the site itself under Help out', () => {
    renderContact();
    expect(screen.getByText('Help out').nextSibling).toHaveTextContent('The code is on GitHub (backend/frontend). Sharing nhfacts.com with others');
    expect(screen.getByRole('link', { name: 'backend' })).toHaveAttribute('href', 'https://github.com/mkorthuis/education-backend');
    expect(screen.getByRole('link', { name: 'frontend' })).toHaveAttribute('href', 'https://github.com/mkorthuis/education-frontend');
    expect(screen.getByRole('link', { name: 'nhfacts.com' })).toHaveAttribute('href', '/');
  });
});
