import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { locationApi } from '@/services/api/endpoints/locations';
import SchoolList from '../SchoolList';

vi.mock('@/services/api/endpoints/locations', () => ({
  locationApi: { getDistricts: vi.fn(), getSchools: vi.fn(), getTowns: vi.fn() },
}));

// Set before each test because the Vitest config resets mocks
beforeEach(() => {
  vi.mocked(locationApi.getDistricts).mockResolvedValue([{ id: 111, name: 'Concord' }]);
  vi.mocked(locationApi.getSchools).mockResolvedValue([
    { id: 20, name: 'Concord High School', district_id: 111, city: 'Concord' },
    { id: 40, name: 'Robert Frost Charter School', district_id: 750, city: 'Antrim', kind: 'charter' },
    { id: 20290, name: 'Concord Christian Academy', district_id: 1022, city: 'Concord', kind: 'private' },
    // In no public district, and neither a charter nor a private school: not listed
    { id: 99, name: 'A Closed Program', district_id: 999, city: 'Concord' },
  ]);
});

const renderList = (address = '/schools') => render(<MemoryRouter initialEntries={[address]}><SchoolList /></MemoryRouter>);
const listed = () => screen.getAllByRole('link').map(link => link.closest('.MuiGrid-item')?.textContent);

describe('the schools page', () => {
  it('lists district, charter and private schools, marking the charter and private ones', async () => {
    renderList();
    expect(await screen.findByText('Concord Christian Academy')).toHaveAttribute('href', '/school/20290');
    expect(listed()).toEqual(['Concord Christian AcademyPrivate', 'Concord High School', 'Robert Frost Charter SchoolCharter']);
    expect(screen.getByRole('button', { name: 'All (3)' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Private Schools (1)' })).toBeInTheDocument();
  });

  it('lists one kind of school, unmarked, from the filter or the address', async () => {
    renderList();
    await userEvent.click(await screen.findByRole('button', { name: 'Private Schools (1)' }));
    expect(listed()).toEqual(['Concord Christian Academy']);
    await userEvent.click(screen.getByRole('button', { name: 'District Schools (1)' }));
    expect(listed()).toEqual(['Concord High School']);
  });

  it('opens on the filter the address names', async () => {
    renderList('/schools?type=private');
    await screen.findByText('Concord Christian Academy');
    expect(listed()).toEqual(['Concord Christian Academy']);
  });
});
