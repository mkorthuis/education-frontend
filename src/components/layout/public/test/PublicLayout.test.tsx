import { lazy } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { ThemeProvider } from '@mui/material';
import { store } from '@/store/store';
import theme from '@/theme';
import PublicLayout from '../PublicLayout';

describe('A page whose code is still downloading', () => {
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it("has the site's header and a spinner until it arrives", async () => {
    vi.stubGlobal('scrollTo', () => {});
    let arrive = (_page: { default: React.FC }) => {};
    const Page = lazy(() => new Promise<{ default: React.FC }>(resolve => { arrive = resolve; }));
    render(
      <Provider store={store}><ThemeProvider theme={theme}><MemoryRouter initialEntries={['/about']}>
        <Routes><Route element={<PublicLayout />}><Route path="/about" element={<Page />} /></Route></Routes>
      </MemoryRouter></ThemeProvider></Provider>,
    );
    expect(screen.getByRole('link', { name: 'NH Education Facts' })).toBeInTheDocument();
    expect(screen.getByRole('progressbar', { name: 'Loading' })).toBeInTheDocument();
    expect(screen.queryByText('Loading...')).toBeNull();
    await act(async () => arrive({ default: () => <h1>The page</h1> }));
    expect(screen.getByRole('heading', { name: 'The page' })).toBeInTheDocument();
    expect(screen.queryByRole('progressbar')).toBeNull();
  });
});
