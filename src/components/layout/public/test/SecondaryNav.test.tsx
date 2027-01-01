import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { ThemeProvider } from '@mui/material';
import { store } from '@/store/store';
import { districtPages, setDistrict, townPicked } from '@/store/slices/pageSlice';
import theme from '@/theme';
import SecondaryNav from '../AppBar/SecondaryNav';
import MainMenu from '../Navigation/MainMenu';

const Address = () => <output>{useLocation().pathname}</output>;
const show = (entry: string) => render(
  <Provider store={store}><ThemeProvider theme={theme}><MemoryRouter initialEntries={[entry]}><SecondaryNav /><Address /></MemoryRouter></ThemeProvider></Provider>,
);
// Albany runs no school, so it has no Academics page
const albany = () => act(() => { store.dispatch(setDistrict({ id: 5, name: 'Albany', availablePages: districtPages({ id: 5, name: 'Albany' }, []) })); });

describe("The section tabs on the property tax page", () => {
  beforeEach(() => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: true, media: query, addListener: () => {}, removeListener: () => {}, addEventListener: () => {}, removeEventListener: () => {}, dispatchEvent: () => false }));
    act(() => { store.dispatch(setDistrict({ id: null, name: '', availablePages: [] })); store.dispatch(townPicked()); });
  });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it('ask for a town before one is picked, and go nowhere', async () => {
    // Even with a district left from the page before
    albany();
    show('/property-taxes');
    const tab = screen.getByRole('tab', { name: 'Financials' });
    await userEvent.hover(tab);
    expect(await screen.findByRole('tooltip')).toHaveTextContent('Pick a town first');
    await userEvent.click(tab);
    expect(store.getState().page.townWanted).toBe(1);
    expect(screen.getByRole('status')).toHaveTextContent('/property-taxes');
  });

  it("lead to the town's district's pages, but for those it doesn't have", async () => {
    show('/property-taxes?town=5');
    // Its district is on its way
    await userEvent.click(screen.getByRole('tab', { name: 'Financials' }));
    expect(screen.getByRole('status')).toHaveTextContent('/property-taxes');
    albany();
    expect(screen.getByRole('tab', { name: 'Academics' })).toBeDisabled();
    // None of them is this page
    expect(screen.queryByRole('tab', { selected: true })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: 'Financials' }));
    expect(screen.getByRole('status')).toHaveTextContent('/district/5/financials');
  });
});

describe("The site's menu on the property tax page", () => {
  const open = (entry: string) => render(
    <Provider store={store}><ThemeProvider theme={theme}><MemoryRouter initialEntries={[entry]}><MainMenu open onClose={() => {}} anchorEl={{ current: null }} /><Address /></MemoryRouter></ThemeProvider></Provider>,
  );
  beforeEach(() => {
    act(() => { store.dispatch(setDistrict({ id: null, name: '', availablePages: [] })); store.dispatch(townPicked()); });
  });
  afterEach(cleanup);

  it('leaves them out before a town is picked, even with a district left from the page before', () => {
    albany();
    open('/property-taxes');
    expect(screen.queryByRole('button', { name: 'Financials' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Statewide Data' })).toBeInTheDocument();
  });

  it("lists the town's district's pages", async () => {
    open('/property-taxes?town=5');
    albany();
    expect(screen.getByRole('button', { name: 'Albany' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Financials' }));
    expect(screen.getByRole('status')).toHaveTextContent('/district/5/financials');
  });

  it('lists no district on other general pages', () => {
    albany();
    open('/about');
    expect(screen.queryByRole('button', { name: 'Financials' })).not.toBeInTheDocument();
  });
});
