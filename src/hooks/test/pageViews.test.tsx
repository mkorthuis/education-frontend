import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderHook } from '@testing-library/react';
import { Provider } from 'react-redux';
import { MemoryRouter } from 'react-router-dom';
import { store } from '@/store/store';
import usePageTracking from '../usePageTracking';

vi.mock('@/utils/environment', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/utils/environment')>()),
  IS_DEV: false,
  GA_MEASUREMENT_ID: 'G-TEST',
}));

describe('page views', () => {
  it('are counted once when someone arrives: sent by the site, not also by Google Analytics\' setup', () => {
    renderHook(usePageTracking, {
      wrapper: ({ children }) => (
        <Provider store={store}>
          <MemoryRouter initialEntries={['/district/113?utm_source=pic-nh&utm_medium=email']}>{children}</MemoryRouter>
        </Provider>
      ),
    });
    const calls = window.dataLayer.map(args => Array.from(args));
    expect(calls).toContainEqual(['config', 'G-TEST', { send_page_view: false }]);
    expect(calls.filter(([command, name]) => command === 'event' && name === 'page_view')).toHaveLength(1);
  });
});
