import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import About from '../About';

const renderAbout = () => render(<MemoryRouter><About /></MemoryRouter>);

describe('the About page', () => {
  it('has one page heading, with the story before what you can do on the site', () => {
    renderAbout();
    expect(screen.getAllByRole('heading', { level: 1 }).map(heading => heading.textContent?.trim())).toEqual(['About NH Education Facts']);
    expect(screen.getAllByRole('heading', { level: 2 }).map(heading => heading.textContent?.trim())).toEqual([
      'The Story Behind NH Education Facts', 'Who We Are', "What's on the Site", 'Our Commitment to Accuracy and Transparency',
      'Help Improve NH Education Facts', 'Future Plans', 'Contact Us',
    ]);
    // The Ask leads the ways to use it
    expect(screen.getAllByRole('heading', { level: 3 }).map(heading => heading.textContent)).toEqual([
      'Ask a question', 'Look up a district or school', 'Explore statewide data', 'What the figures cover',
    ]);
  });

  it('links the Ask page, as it does the districts, schools and statewide pages', () => {
    renderAbout();
    // Under What's on the Site and Future Plans
    expect(screen.getAllByRole('link', { name: 'Ask a Question' }).map(link => link.getAttribute('href'))).toEqual(['/ask', '/ask']);
    expect(screen.queryByRole('button')).not.toBeInTheDocument();
  });

  it('lists what the figures cover, topic by topic, and where they come from', () => {
    renderAbout();
    const topics = screen.getByText('Financials:').closest('ul')!;
    expect([...topics.querySelectorAll('strong')].map(topic => topic.textContent)).toEqual([
      'Academics:', 'Graduation and college:', 'Financials:', 'Staff:', 'Enrollment:', 'Safety:', 'Education Freedom Accounts:',
    ]);
    expect(topics).not.toHaveTextContent(/\(state/);
    expect(screen.getByRole('link', { name: 'Data Sources' })).toHaveAttribute('href', '/datasources');
    expect(screen.getByText(/private schools' own websites for their tuition/)).toBeInTheDocument();
  });

  it('links the districts, schools and statewide pages, and gives one address to write to', () => {
    renderAbout();
    expect(screen.getByRole('link', { name: 'school district' })).toHaveAttribute('href', '/districts');
    expect(screen.getByRole('link', { name: 'statewide pages' })).toHaveAttribute('href', '/state');
    expect(screen.getAllByRole('link', { name: 'webmaster@nhfacts.com' }).map(link => link.getAttribute('href')))
      .toEqual(['mailto:webmaster@nhfacts.com', 'mailto:webmaster@nhfacts.com']);
  });
});
