import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AxiosError, AxiosHeaders } from 'axios';
import { store } from '@/store/store';
import { askQuestion, AskTurn, clearTurns, contextFrom, setMoreTime, setDraft } from '@/store/slices/askSlice';
import { AskAnswer, askApi, AskPlace } from '@/services/api/endpoints/ask';
import Home from '@/pages/Home';
import ScrollToTop from '@/components/ScrollToTop';
import AskPage from '../AskPage';
import PlaceAsk from '../PlaceAsk';

vi.mock('@/services/api/endpoints/ask', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/services/api/endpoints/ask')>();
  return { ...original, askApi: { ask: vi.fn(), conversation: vi.fn(), moreTimeLeft: vi.fn() } };
});
// The home page's place search loads these
vi.mock('@/services/api/endpoints/locations', () => ({
  locationApi: {
    getDistricts: vi.fn().mockResolvedValue([{ id: 111, name: 'Concord', grades: [] }]),
    getTowns: vi.fn().mockResolvedValue([]),
    getSchools: vi.fn().mockResolvedValue([]),
  },
}));
const ask = vi.mocked(askApi.ask);
const conversation = vi.mocked(askApi.conversation);
const moreTimeLeft = vi.mocked(askApi.moreTimeLeft);

const answer = (overrides: Partial<AskAnswer> = {}): AskAnswer => ({
  status: 'answered',
  answer: ['Concord spent $24,351 per student in 2024-25.', 'That is more than the state average.'],
  charts: [],
  tables: [],
  references: [{ label: 'Concord School District: Financials', path: '/district/111/financials' }],
  follow_ups: ['What do Concord teachers earn?'],
  cached: false,
  ...overrides,
});

const httpError = (status: number) =>
  new AxiosError('failed', 'ERR_BAD_RESPONSE', undefined, undefined, {
    status, statusText: '', data: {}, headers: {}, config: { headers: new AxiosHeaders() },
  });

type Entry = string | { pathname: string; state?: unknown };

const renderAt = (entry: Entry = '/ask') =>
  render(
    <Provider store={store}>
      <MemoryRouter initialEntries={[entry]}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/ask" element={<AskAt />} />
          <Route path="/ask/:chat" element={<AskAt />} />
          <Route path="/district/:id/ask/:chat?" element={<AskAt />} />
          <Route path="/school/:id/ask/:chat?" element={<AskAt />} />
        </Routes>
      </MemoryRouter>
    </Provider>
  );

/** The Ask page, with its address under it to check */
const AskAt = () => <><AskPage /><p>Address: {useLocation().pathname}</p></>;

/** Puts the question in the field directly, for tests that ask several */
const fillAndAsk = async (question: string) => {
  store.dispatch(setDraft(question));
  await userEvent.click(screen.getByRole('button', { name: 'Ask' }));
};

const typeAndAsk = async (question: string) => {
  await userEvent.type(screen.getByLabelText('Your question'), question);
  await userEvent.click(screen.getByRole('button', { name: 'Ask' }));
};

// jsdom has no scrolling
Element.prototype.scrollIntoView = vi.fn();

// The first renders can take more than the default 5 s while the rest of the suite runs
describe('Ask page', { timeout: 15000 }, () => {
  beforeEach(() => {
    ask.mockReset();
    store.dispatch(clearTurns());
    store.dispatch(setMoreTime(false));
  });

  it('asks nothing for an empty question and says why', async () => {
    renderAt();
    // No tip under the field until there's something to say
    expect(screen.queryByText(/personal details/)).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Ask' }));
    // On screen, and announced to screen readers a moment later
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Type a question first, or choose an example.'));
    expect(screen.getAllByText('Type a question first, or choose an example.')).toHaveLength(2);
    expect(ask).not.toHaveBeenCalled();
  });

  it('counts characters near the limit and blocks a question that is too long', async () => {
    renderAt();
    store.dispatch(setDraft('x'.repeat(523)));
    await userEvent.click(screen.getByRole('button', { name: 'Ask' }));
    expect(screen.getByText('523 of 500 characters. Please shorten your question.')).toBeInTheDocument();
    expect(ask).not.toHaveBeenCalled();
  });

  it('shows the answer as plain text under the question, with links to check it', async () => {
    ask.mockResolvedValue(answer({ answer: ['<b>Not bold</b> 2024-25'] }));
    renderAt();
    await typeAndAsk('How much does Concord spend per student?');

    expect(await screen.findByText('<b>Not bold</b>', { exact: false })).toBeInTheDocument();
    // The question is the heading of its answer, and has focus
    expect(screen.getByRole('heading', { name: 'How much does Concord spend per student?' })).toHaveFocus();
    expect(screen.getByRole('link', { name: /Concord School District: Financials/ })).toHaveAttribute('href', '/district/111/financials');
    // Each link is an item of its list, so screen readers count them right
    expect(screen.getByRole('link', { name: /Concord School District: Financials/ }).closest('li')?.parentElement?.tagName).toBe('UL');
    // Announced a moment later, so a repeated message is read again
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Answer ready.'));
    // The field is empty and ready for the next question
    expect(screen.getByLabelText('Ask your next question')).toHaveValue('');
  });

  it('brings each question to the top once it is answered, not the page', async () => {
    const toTop = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    const shown: string[] = [];
    vi.spyOn(Element.prototype, 'scrollIntoView').mockImplementation(function (this: Element) {
      shown.push(this.querySelector('h2')?.textContent ?? '');
    });
    // Where the question is on the screen: under the header, until the reader scrolls into its answer
    let questionTop = 400;
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => ({ top: questionTop } as DOMRect));
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/ask']}>
          <ScrollToTop />
          <Routes><Route path="/ask/:chat?" element={<AskAt />} /></Routes>
        </MemoryRouter>
      </Provider>
    );
    // Opening the page starts at its top
    expect(toTop).toHaveBeenCalledTimes(1);

    for (const [question, link] of [['First question?', 'ScrollOne1'], ['Second question?', 'ScrollTwo2'], ['Third question?', 'ScrollThr3']]) {
      shown.length = 0;
      ask.mockResolvedValueOnce(answer({ answer: [`Answer to: ${question}`], follow_ups: [], share_id: link }));
      await fillAndAsk(question);
      // The address takes the answer's link
      expect(await screen.findByText(`Address: /ask/${link}`)).toBeInTheDocument();
      // Once when it's asked and once when it's answered
      await waitFor(() => expect(shown).toEqual([question, question]));
    }
    expect(toTop).toHaveBeenCalledTimes(1);

    // Someone already reading the answer stays where they are
    questionTop = -300;
    shown.length = 0;
    ask.mockResolvedValueOnce(answer({ answer: ['Answer to the last.'], follow_ups: [], share_id: 'ScrollFou4' }));
    await fillAndAsk('Fourth question?');
    expect(await screen.findByText('Address: /ask/ScrollFou4')).toBeInTheDocument();
    await act(() => new Promise(resolve => setTimeout(resolve, 50)));
    expect(shown).toEqual(['Fourth question?']);
    expect(toTop).toHaveBeenCalledTimes(1);
    vi.restoreAllMocks();
    Element.prototype.scrollIntoView = vi.fn();
  });

  it('keeps earlier questions and answers when a follow-up is asked', async () => {
    ask.mockResolvedValueOnce(answer());
    renderAt();
    await typeAndAsk('How much does Concord spend per student?');
    expect(await screen.findByText(/Concord spent \$24,351 per student/)).toBeInTheDocument();

    ask.mockResolvedValueOnce(answer({ answer: ['Concord teachers earned $90,763 on average.'], follow_ups: [] }));
    await userEvent.click(screen.getByRole('button', { name: 'What do Concord teachers earn?' }));
    expect(await screen.findByText('Concord teachers earned $90,763 on average.')).toBeInTheDocument();
    // The follow-up brings the question before it, so it can refer back
    expect(ask).toHaveBeenLastCalledWith(
      'What do Concord teachers earn?',
      [{ question: 'How much does Concord spend per student?', answer: answer().answer }],
      expect.anything(),
      false,
      expect.any(Function),
      null,
      null,
    );
    // Both questions are on the page, in the order asked
    const questions = screen.getAllByRole('heading', { level: 2 }).map(heading => heading.textContent);
    expect(questions).toEqual(['How much does Concord spend per student?', 'What do Concord teachers earn?', 'Continue the Discussion']);

    await userEvent.click(screen.getByRole('button', { name: 'Clear All Questions' }));
    expect(screen.queryByText('Concord teachers earned $90,763 on average.')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Your question')).toHaveFocus();
  });

  it('sends the answered questions on the page with each new one, and starts fresh when cleared', async () => {
    renderAt();
    for (const place of ['Concord', 'Bedford', 'Nashua', 'Keene']) {
      ask.mockResolvedValueOnce(answer({ answer: [`${place} answer.`], follow_ups: [] }));
      await fillAndAsk(`How did ${place} do in math?`);
      expect(await screen.findByText(`${place} answer.`)).toBeInTheDocument();
    }
    ask.mockResolvedValueOnce(answer({ answer: ['Keene science answer.'], follow_ups: [] }));
    await fillAndAsk('What about science?');
    expect(await screen.findByText('Keene science answer.')).toBeInTheDocument();
    expect(ask).toHaveBeenLastCalledWith('What about science?', [
      { question: 'How did Concord do in math?', answer: ['Concord answer.'] },
      { question: 'How did Bedford do in math?', answer: ['Bedford answer.'] },
      { question: 'How did Nashua do in math?', answer: ['Nashua answer.'] },
      { question: 'How did Keene do in math?', answer: ['Keene answer.'] },
    ], expect.anything(), false, expect.any(Function), null, null);

    await userEvent.click(screen.getByRole('button', { name: 'Clear All Questions' }));
    ask.mockResolvedValueOnce(answer({ answer: ['Statewide science answer.'], follow_ups: [] }));
    await fillAndAsk('What about science?');
    expect(await screen.findByText('Statewide science answer.')).toBeInTheDocument();
    expect(ask).toHaveBeenLastCalledWith('What about science?', [], expect.anything(), false, expect.any(Function), null, null);
  }, 15000);

  it('asks the question it was opened with', async () => {
    ask.mockResolvedValue(answer());
    renderAt({ pathname: '/ask', state: { question: 'How much does Concord spend per student?' } });
    expect(await screen.findByText(/Concord spent \$24,351 per student/)).toBeInTheDocument();
    expect(ask).toHaveBeenCalledTimes(1);
  });

  it('draws years as a line chart, other categories as bars, and formats table columns by unit', async () => {
    ask.mockResolvedValue(answer({
      charts: [
        { title: 'Cost per Student, Concord', kind: 'line', unit: 'dollars', x_label: 'School year', series: ['All grades'],
          points: [{ label: '2023-24', values: [23000] }, { label: '2024-25', values: [24351] }] },
        { title: 'Cost per Student by District', kind: 'bar', unit: 'dollars', x_label: 'District', series: ['Cost per student'],
          points: [{ label: 'Jackson', values: [50323] }, { label: 'Freedom', values: [41267] }] },
      ],
      tables: [{
        title: 'Graduation by Class', unit: 'percent', columns: ['Class', 'Graduated', 'Students in class'],
        units: [null, 'percent', 'count'], rows: [['Class of 2025', 87.5, 12980], ['Class of 2024', '<10%', null]],
      }],
    }));
    renderAt();
    await typeAndAsk('Spending?');

    const line = (await screen.findByText('Cost per Student, Concord')).closest('figure')!;
    expect(within(line).getByText(/^Line chart\./)).toHaveTextContent('All grades: $23,000 in 2023-24 and $24,351 in 2024-25');
    const bars = screen.getByText('Cost per Student by District').closest('figure')!;
    expect(within(bars).getByText(/^Bar chart\./)).toHaveTextContent('Jackson: $50,323. Freedom: $41,267.');
    expect(within(bars).queryByText(/From this site's data/)).not.toBeInTheDocument();
    const row = screen.getByText('Class of 2025').closest('tr')!;
    expect(within(row).getByText('87.5%')).toBeInTheDocument();
    expect(within(row).getByText('12,980')).toBeInTheDocument();
    expect(within(screen.getByText('Class of 2024').closest('tr')!).getByText('<10%')).toBeInTheDocument();
    expect(screen.queryByText(/From this site's data/)).not.toBeInTheDocument();
  });

  it('charts tax years as years and shows tax rates to the cent', async () => {
    ask.mockResolvedValue(answer({
      charts: [
        { title: 'Total Tax Rate, Conway', kind: 'line', unit: 'rate', x_label: 'Tax year', series: ['Total'],
          points: [{ label: '2024', values: [11.32] }, { label: '2025', values: [11.5] }] },
      ],
      tables: [{
        title: 'Tax Rates, Conway', unit: 'rate', columns: ['Tax year', 'Local school', 'School share of the total'],
        units: [null, 'rate', 'percent'], rows: [['2025', 7.12, 71.3], ['2023', -2.58, null]],
      }],
    }));
    renderAt();
    await typeAndAsk('Tax rate?');

    const line = (await screen.findByText('Total Tax Rate, Conway')).closest('figure')!;
    expect(within(line).getByText(/^Line chart\./)).toHaveTextContent('Total: $11.32 in 2024 and $11.50 in 2025');
    const row = screen.getByText('$7.12').closest('tr')!;
    expect(within(row).getByText('2025')).toBeInTheDocument();
    expect(within(row).getByText('71.3%')).toBeInTheDocument();
    expect(within(screen.getByText('-$2.58').closest('tr')!).getByText('2023')).toBeInTheDocument();
  });

  it("marks the state test's results as the academic pages do, and no other chart", async () => {
    ask.mockResolvedValue(answer({
      charts: [
        { title: 'Percent Proficient, Concord', kind: 'line', unit: 'percent', x_label: 'School year', series: ['Math'], state_test: true,
          points: ['2016-17', '2017-18', '2018-19', '2020-21', '2021-22'].map((label, index) => ({ label, values: [40 + index] })) },
        { title: 'Students, Concord', kind: 'line', unit: 'count', x_label: 'School year', series: ['Students'],
          points: [{ label: '2018-19', values: [4500] }, { label: '2020-21', values: [4300] }] },
      ],
    }));
    renderAt();
    await typeAndAsk('Scores?');

    const scores = (await screen.findByText('Percent Proficient, Concord')).closest('figure')!;
    // The test change within its years (not 2014-15's), and the year with no test
    expect(within(scores).getByText(/^Test changed in/).textContent).toBe('Test changed in 2017-18. No test in 2019-20.');
    // Compared only on the current test
    expect(within(scores).getByText(/^Line chart\./)).toHaveTextContent('Since 2017-18, when the measure last changed: Math: 41% in 2017-18 and 44% in 2021-22.');
    await userEvent.click(within(scores).getByRole('button', { name: 'Table' }));
    expect(within(scores).getByText('2019-20')).toBeInTheDocument();

    // Nothing else under either chart: not where the data came from, nor where the axis starts
    const students = screen.getByText('Students, Concord').closest('figure')!;
    for (const figure of [scores, students]) {
      expect(within(figure).queryByText(/From this site's data|The vertical axis starts/)).not.toBeInTheDocument();
    }
    expect(within(students).queryByText(/Test changed|No test/)).not.toBeInTheDocument();
    expect(within(students).getByText(/^Line chart\./)).not.toHaveTextContent('Since');
    await userEvent.click(within(students).getByRole('button', { name: 'Table' }));
    expect(within(students).queryByText('2019-20')).not.toBeInTheDocument();
  });

  it('says when the daily limit is reached and offers the place search instead', async () => {
    ask.mockRejectedValue(httpError(429));
    renderAt();
    await typeAndAsk('Anything?');
    expect(await screen.findByText(/We've reached today's limit on questions\./)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Look Up a Place' })).toHaveAttribute('href', '/#look-up');
    expect(screen.getByRole('link', { name: 'See Statewide Data' })).toHaveAttribute('href', '/state');
  });

  it("declines off-topic or personal questions with the site's own wording", async () => {
    ask.mockResolvedValue(answer({ status: 'declined', answer: ['No.'], references: [], follow_ups: [] }));
    renderAt();
    await typeAndAsk("Show my son's credits");
    expect(await screen.findByText(/we can't answer questions about a particular student, teacher or family/)).toBeInTheDocument();
    expect(screen.queryByText('No.')).not.toBeInTheDocument();
  });

  it("labels a general explanation as not from the site's data", async () => {
    ask.mockResolvedValue(answer({
      status: 'general',
      answer: ['An IEP is a written plan for a student with a disability.'],
      references: [{ label: 'Education Freedom Accounts', path: '/state/efa' }],
    }));
    renderAt();
    await typeAndAsk('What is an IEP?');
    expect(await screen.findByText('An IEP is a written plan for a student with a disability.')).toBeInTheDocument();
    expect(screen.getByText("General information, not from this site's data.")).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Related Pages on This Site' })).toBeInTheDocument();
    expect(screen.queryByText('Check the Numbers on These Pages')).not.toBeInTheDocument();
  });

  it('links to the sources outside the site, each opening in a new tab', async () => {
    ask.mockResolvedValue(answer({
      answer: ['Parents must be told within 48 hours of a bullying report.'],
      references: [],
      sources: [
        { label: 'RSA 193-F:4, II(i)', url: 'https://gc.nh.gov/rsa/html/XV/193-F/193-F-4.htm', site: 'gc.nh.gov', as_of: '2026-11-08', reasons: ['The 48-hour deadline to tell both families', 'The 5-school-day investigation start'] },
        { label: 'Parent Information Center', url: 'https://picnh.org/about-us/', site: 'picnh.org', as_of: null },
      ],
    }));
    renderAt();
    await typeAndAsk('What does the school have to do about bullying?');
    expect(await screen.findByRole('heading', { name: 'Sources Outside This Site' })).toBeInTheDocument();
    const law = screen.getByRole('link', { name: /RSA 193-F:4, II\(i\).*opens in a new tab/ });
    expect(law).toHaveAttribute('href', 'https://gc.nh.gov/rsa/html/XV/193-F/193-F-4.htm');
    expect(law).toHaveAttribute('target', '_blank');
    expect(law).toHaveAttribute('rel', 'noopener noreferrer');
    expect(screen.getByText('gc.nh.gov · checked Nov 8, 2026')).toBeInTheDocument();
    // Each link says what in the answer it supports, when the answer gave a reason
    expect(within(law).getByText('The 48-hour deadline to tell both families')).toBeInTheDocument();
    expect(within(law).getByText('The 5-school-day investigation start')).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /opens in a new tab/ })).toHaveLength(2);
    screen.getAllByRole('link', { name: /opens in a new tab/ }).forEach(link => expect(link.parentElement?.tagName).toBe('LI'));
    expect(screen.getByText('picnh.org')).toBeInTheDocument();
  });

  it('shows no outside sources for answers without them', async () => {
    ask.mockResolvedValue(answer());
    renderAt();
    await typeAndAsk('How much does Concord spend per student?');
    expect(await screen.findByText(/Concord spent \$24,351 per student/)).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Sources Outside This Site' })).not.toBeInTheDocument();
  });

  it('shows the answer as it is written, then the whole answer with its links', async () => {
    let finish: (value: AskAnswer) => void = () => {};
    ask.mockImplementation((_question, _history, _signal, _deep, onPartial) => {
      onPartial?.(['Concord spent $24,351']);
      return new Promise(resolve => { finish = resolve; });
    });
    renderAt();
    await typeAndAsk('How much does Concord spend per student?');
    expect(await screen.findByText('Concord spent $24,351')).toBeInTheDocument();
    expect(screen.getByText('Writing the answer. Charts and links come next.')).toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'How much does Concord spend per student?' })).toHaveAttribute('aria-busy', 'true');
    await act(async () => finish(answer()));
    expect(await screen.findByText('Check the Numbers on These Pages')).toBeInTheDocument();
    expect(screen.queryByText('Writing the answer. Charts and links come next.')).not.toBeInTheDocument();
    expect(screen.getByRole('region', { name: 'How much does Concord spend per student?' })).toHaveAttribute('aria-busy', 'false');
  });

  it('asks taking more time when it is switched on, and says so', async () => {
    ask.mockResolvedValue(answer());
    renderAt();
    expect(screen.getByRole('button', { name: 'About Take More Time' })).toHaveAccessibleDescription(/takes more time to reason/);
    await userEvent.click(screen.getByRole('checkbox', { name: 'Take More Time' }));
    await typeAndAsk('How does New Hampshire compare with Massachusetts on NAEP math?');
    await waitFor(() => expect(ask).toHaveBeenLastCalledWith('How does New Hampshire compare with Massachusetts on NAEP math?', [], expect.anything(), true, expect.any(Function), null, null));
    expect(await screen.findByText('You asked, taking more time')).toBeInTheDocument();
    // Off again, the next question is asked the usual way
    await userEvent.click(screen.getByRole('checkbox', { name: 'Take More Time' }));
    await fillAndAsk('How much does Concord spend per student?');
    await waitFor(() => expect(ask).toHaveBeenLastCalledWith('How much does Concord spend per student?', expect.anything(), expect.anything(), false, expect.any(Function), null, null));
  });

  it('asks an example question in one tap', async () => {
    ask.mockResolvedValue(answer());
    renderAt();
    await userEvent.click(screen.getByRole('button', { name: 'How much does Concord spend per student?' }));
    await waitFor(() => expect(ask).toHaveBeenCalledWith('How much does Concord spend per student?', [], expect.anything(), false, expect.any(Function), null, null));
    expect(await screen.findByRole('heading', { name: 'How much does Concord spend per student?' })).toBeInTheDocument();
  });
});

describe('Sharing a conversation by its link', { timeout: 15000 }, () => {
  const shared = (shareId: string, question: string, text: string, overrides: Record<string, unknown> = {}) => ({
    share_id: shareId, question, deep: false, place: null, asked_on: '2026-11-20', answer: answer({ answer: [text], follow_ups: [], share_id: shareId }), ...overrides,
  });

  beforeEach(() => {
    ask.mockReset();
    conversation.mockReset();
    store.dispatch(clearTurns());
    store.dispatch(setMoreTime(false));
  });

  it("puts each answer's link in the address, and a follow-up continues its conversation", async () => {
    ask.mockResolvedValueOnce(answer({ share_id: 'FirstLink1' }));
    renderAt();
    await typeAndAsk('How much does Concord spend per student?');
    expect(await screen.findByText('Address: /ask/FirstLink1')).toBeInTheDocument();

    ask.mockResolvedValueOnce(answer({ answer: ['Concord teachers earned $90,763 on average.'], follow_ups: [], share_id: 'SecondLnk2' }));
    await userEvent.click(screen.getByRole('button', { name: 'What do Concord teachers earn?' }));
    expect(await screen.findByText('Address: /ask/SecondLnk2')).toBeInTheDocument();
    // The follow-up names the answer it follows, whose saved conversation the server continues
    expect(ask).toHaveBeenLastCalledWith('What do Concord teachers earn?', expect.any(Array), expect.anything(), false, expect.any(Function), null, 'FirstLink1');
    // Its own answers stay on the page: nothing to load
    expect(conversation).not.toHaveBeenCalled();
  });

  it('shows a shared conversation from its link, as it was answered, without asking again', async () => {
    conversation.mockResolvedValueOnce([
      shared('FirstLink1', 'How did Concord do in math?', 'Concord was 40% in math.'),
      shared('SecondLnk2', 'What about science?', 'Concord was 38% in science.', { deep: true }),
    ]);
    renderAt('/ask/SecondLnk2');
    expect(await screen.findByText('Concord was 38% in science.')).toBeInTheDocument();
    expect(conversation).toHaveBeenCalledWith('SecondLnk2');
    expect(ask).not.toHaveBeenCalled();
    expect(screen.getAllByRole('heading', { level: 2 }).map(heading => heading.textContent))
      .toEqual(['How did Concord do in math?', 'What about science?', 'Continue the Discussion']);
    expect(screen.getByText('Asked on November 20, 2026, taking more time')).toBeInTheDocument();

    // Continued by whoever opened it: a new branch after the link's last answer
    ask.mockResolvedValueOnce(answer({ answer: ['Concord was 45% in reading.'], follow_ups: [], share_id: 'ThirdLink3' }));
    await fillAndAsk('And reading?');
    expect(await screen.findByText('Address: /ask/ThirdLink3')).toBeInTheDocument();
    expect(ask).toHaveBeenLastCalledWith('And reading?', [
      { question: 'How did Concord do in math?', answer: ['Concord was 40% in math.'] },
      { question: 'What about science?', answer: ['Concord was 38% in science.'] },
    ], expect.anything(), false, expect.any(Function), null, 'SecondLnk2');
  });

  it("puts a district or school page's answers on that page's own link", async () => {
    ask.mockResolvedValueOnce(answer({ answer: ['Concord graduated 73%.'], follow_ups: [], share_id: 'DistLink01' }));
    const { unmount } = renderAt({ pathname: '/district/111/ask', state: { question: "What's the graduation rate?", context: [], deep: false } });
    expect(await screen.findByText('Address: /district/111/ask/DistLink01')).toBeInTheDocument();
    unmount();

    store.dispatch(clearTurns());
    ask.mockResolvedValueOnce(answer({ answer: ['Concord High graduated 75%.'], follow_ups: [], share_id: 'SchlLink01' }));
    renderAt({ pathname: '/school/20/ask', state: { question: "What's the graduation rate?", context: [], deep: false } });
    expect(await screen.findByText('Address: /school/20/ask/SchlLink01')).toBeInTheDocument();
    expect(ask).toHaveBeenLastCalledWith("What's the graduation rate?", [], expect.anything(), false, expect.any(Function), { kind: 'school', id: 20 }, null);
  });

  it("moves a district page's conversation to that page", async () => {
    const concord = { kind: 'district' as const, id: 111 };
    conversation.mockResolvedValueOnce([shared('PlaceLink1', "What's the graduation rate?", 'Concord graduated 73%.', { place: concord })]);
    renderAt('/ask/PlaceLink1');
    expect(await screen.findByText('Address: /district/111/ask/PlaceLink1')).toBeInTheDocument();
    expect(await screen.findByText('Concord graduated 73%.')).toBeInTheDocument();
  });

  it("says when a link's conversation isn't there, and offers to try again when it couldn't be loaded", async () => {
    conversation.mockRejectedValueOnce(httpError(404));
    const { unmount } = renderAt('/ask/GoneLink01');
    expect(await screen.findByText(/That conversation wasn't found\. Links to answers last a year\./)).toBeInTheDocument();
    expect(screen.getByLabelText('Your question')).toBeInTheDocument();
    unmount();

    store.dispatch(clearTurns());
    conversation.mockRejectedValueOnce(httpError(500));
    renderAt('/ask/DownLink01');
    expect(await screen.findByText("The conversation couldn't be loaded.")).toBeInTheDocument();
    conversation.mockResolvedValueOnce([shared('DownLink01', 'How did Concord do in math?', 'Concord was 40% in math.')]);
    await userEvent.click(screen.getByRole('button', { name: 'Try Again' }));
    expect(await screen.findByText('Concord was 40% in math.')).toBeInTheDocument();
  });
});

describe('Follow-up context', () => {
  const turn = (n: number, overrides: Partial<AskTurn> = {}): AskTurn => ({
    id: String(n), question: `Question ${n}?`, context: [], deep: false, place: null, parent: null, status: 'succeeded', partial: [],
    response: answer({ answer: [`Answer ${n}.`] }), error: null, shareId: null, askedOn: null, ...overrides,
  });

  it('keeps the last ten answered questions, skipping declined and failed ones', () => {
    const turns = [
      ...Array.from({ length: 12 }, (_, n) => turn(n)),
      turn(12, { response: answer({ status: 'declined' }) }),
      turn(13, { status: 'failed', response: null, error: 'server' }),
    ];
    const context = contextFrom(turns);
    expect(context.map(earlier => earlier.question)).toEqual(Array.from({ length: 10 }, (_, n) => `Question ${n + 2}?`));
    expect(context[9]).toEqual({ question: 'Question 11?', answer: ['Answer 11.'] });
  });
});

// Typing on the home page, then opening the Ask page, can take over the default 5 seconds while the whole suite runs
const PAGE_CHANGE_MS = 15000;

describe('Home page', () => {
  beforeEach(() => {
    ask.mockReset();
    store.dispatch(clearTurns());
    store.dispatch(setMoreTime(false));
  });

  it('offers both ways in: look up a place, or ask a question', () => {
    renderAt('/');
    expect(screen.getByRole('heading', { name: 'Look Up a District or School' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Or Try Asking a Question' })).toBeInTheDocument();
    expect(screen.getByLabelText('District or school')).toBeInTheDocument();
    // Phones get plain links and wider screens a list; jsdom applies neither breakpoint, so both are here
    screen.getAllByRole('link', { name: /All Districts/ }).forEach(link => {
      expect(link).toHaveAttribute('href', '/districts');
      // An item of its list, so screen readers count the three right
      expect(link.closest('li')?.parentElement?.tagName).toBe('UL');
    });
  });

  it('lists the statewide pages but the state share page', () => {
    renderAt('/');
    expect(screen.getByRole('link', { name: /Statewide Overview/ })).toHaveAttribute('href', '/state');
    expect(screen.getByRole('link', { name: /Financials/ })).toHaveAttribute('href', '/state/financials');
    expect(screen.queryByText(/Pays More for Schools/)).not.toBeInTheDocument();
  });

  it('asks from the home page taking more time when it is switched on', async () => {
    ask.mockResolvedValue(answer());
    renderAt('/');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Take More Time' }));
    await typeAndAsk('How does New Hampshire compare with Massachusetts on NAEP math?');
    await waitFor(() => expect(ask).toHaveBeenCalledWith('How does New Hampshire compare with Massachusetts on NAEP math?', [], expect.anything(), true, expect.any(Function), null, null), { timeout: 5000 });
    expect(await screen.findByText('You asked, taking more time', {}, { timeout: 5000 })).toBeInTheDocument();
    // The switch stays on for the Ask page's next question
    expect(screen.getByRole('checkbox', { name: 'Take More Time' })).toBeChecked();
  }, PAGE_CHANGE_MS);

  it('opens the Ask page with the question and its answer', async () => {
    ask.mockResolvedValue(answer());
    renderAt('/');
    await typeAndAsk('How much does Concord spend per student?');
    // Opening another page takes longer than the default second on a busy machine
    expect(await screen.findByRole('heading', { name: 'Ask About New Hampshire Schools' }, { timeout: 5000 })).toBeInTheDocument();
    expect(await screen.findByText(/Concord spent \$24,351 per student/, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(ask).toHaveBeenCalledTimes(1);
  }, PAGE_CHANGE_MS);

  it('starts a new discussion, clearing the questions asked before', async () => {
    ask.mockResolvedValue(answer({ answer: ['Earlier answer.'] }));
    await store.dispatch(askQuestion({ question: 'What is the average class size in Claremont?', context: [] }));
    expect(store.getState().ask.turns).toHaveLength(1);
    ask.mockResolvedValue(answer());
    renderAt('/');
    await typeAndAsk('How much does Concord spend per student?');
    expect(await screen.findByText(/Concord spent \$24,351 per student/, {}, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.queryByText('What is the average class size in Claremont?')).not.toBeInTheDocument();
    expect(screen.queryByText('Earlier answer.')).not.toBeInTheDocument();
    // Asked on its own, not as a follow-up
    expect(ask).toHaveBeenLastCalledWith('How much does Concord spend per student?', [], expect.anything(), false, expect.any(Function), null, null);
  }, PAGE_CHANGE_MS);
});

const CONCORD: AskPlace = { kind: 'district', id: 111 };

describe('Take More Time\'s daily limit', () => {
  beforeEach(() => {
    ask.mockReset();
    store.dispatch(clearTurns());
    store.dispatch(setMoreTime(false));
  });

  it('hides the switch once the day\'s answers are used, and brings it back when there are more', async () => {
    moreTimeLeft.mockResolvedValue(true);
    ask.mockResolvedValue(answer({ follow_ups: [] }));
    const { unmount } = renderAt('/ask');
    await userEvent.click(screen.getByRole('checkbox', { name: 'Take More Time' }));
    // This one is the day's last
    moreTimeLeft.mockResolvedValue(false);
    await fillAndAsk('How does Concord compare with the state?');
    expect(ask).toHaveBeenLastCalledWith('How does Concord compare with the state?', [], expect.anything(), true, expect.any(Function), null, null);
    await waitFor(() => expect(screen.queryByRole('checkbox', { name: 'Take More Time' })).not.toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'About Take More Time' })).not.toBeInTheDocument();
    // The next question is asked the usual way
    await fillAndAsk('And Bedford?');
    await waitFor(() => expect(ask).toHaveBeenCalledTimes(2));
    expect(ask.mock.calls[1][3]).toBe(false);
    unmount();

    moreTimeLeft.mockResolvedValue(true);
    renderAt('/ask');
    expect(await screen.findByRole('checkbox', { name: 'Take More Time' })).not.toBeChecked();
  });

  it('keeps the switch when the server can\'t say', async () => {
    moreTimeLeft.mockRejectedValue(httpError(500));
    renderAt('/ask');
    await waitFor(() => expect(moreTimeLeft).toHaveBeenCalled());
    expect(screen.getByRole('checkbox', { name: 'Take More Time' })).toBeInTheDocument();
  });
});

describe('Asking from a district or school page', () => {
  beforeEach(() => {
    ask.mockReset();
    store.dispatch(clearTurns());
    store.dispatch(setMoreTime(false));
  });

  it('opens a ready question\'s saved answer at once, without asking it again', async () => {
    const londonderry: AskPlace = { kind: 'district', id: 319 };
    const question = /^How much does Hooksett pay for its students to attend Londonderry High School/;
    conversation.mockReset().mockResolvedValue([{
      share_id: '4iZoC4bPr1', question: 'How much does Hooksett pay for its students to attend Londonderry High School, and how does that compare with what each student costs?',
      deep: false, place: londonderry, asked_on: '2026-12-30', answer: answer({ answer: ['Hooksett pays a base tuition.'] }),
    }]);
    renderAt('/district/319/ask');
    await userEvent.click(await screen.findByRole('button', { name: question }));
    expect(await screen.findByText('Hooksett pays a base tuition.')).toBeInTheDocument();
    expect(conversation.mock.calls[0][0]).toBe('4iZoC4bPr1');
    expect(ask).not.toHaveBeenCalled();
    expect(screen.getByText('Address: /district/319/ask/4iZoC4bPr1')).toBeInTheDocument();
  });

  it('has ready questions only for real districts, each with an answer\'s link', async () => {
    const { default: ready } = await import('../readyQuestions.json');
    Object.entries(ready).forEach(([districtId, questions]) => {
      expect(districtId).toMatch(/^\d+$/);
      expect(questions.length).toBeGreaterThan(0);
      questions.forEach(({ question, chat }) => {
        expect(question).toMatch(/\?$/);
        expect(chat).toMatch(/^[A-Za-z0-9]{1,16}$/);
      });
      expect(new Set(questions.map(({ question }) => question)).size).toBe(questions.length);
    });
  });

  it("asks its own page's questions about the district, follow-ups too, and keeps them to that page", async () => {
    ask.mockResolvedValueOnce(answer({ answer: ['Concord graduated 73%.'], follow_ups: [] }));
    const { unmount } = renderAt({ pathname: '/district/111/ask', state: { question: "What's the graduation rate?", context: [], deep: false } });
    expect(await screen.findByText('Concord graduated 73%.')).toBeInTheDocument();
    expect(ask).toHaveBeenLastCalledWith("What's the graduation rate?", [], expect.anything(), false, expect.any(Function), CONCORD, null);
    // Opened with a question: no examples to try
    expect(screen.queryByText('Or try one of these:')).not.toBeInTheDocument();

    ask.mockResolvedValueOnce(answer({ answer: ['Concord science answer.'], follow_ups: [] }));
    await fillAndAsk('What about science?');
    expect(await screen.findByText('Concord science answer.')).toBeInTheDocument();
    expect(ask).toHaveBeenLastCalledWith('What about science?', [{ question: "What's the graduation rate?", answer: ['Concord graduated 73%.'] }],
      expect.anything(), false, expect.any(Function), CONCORD, null);
    unmount();

    // The Ask page for any place doesn't show them, and its questions are about no place
    renderAt('/ask');
    expect(screen.getByRole('heading', { level: 1, name: 'Ask About New Hampshire Schools' })).toBeInTheDocument();
    expect(screen.getByText(/^Ask about any district or school, or the whole state\./)).toBeInTheDocument();
    expect(screen.queryByText('Concord science answer.')).not.toBeInTheDocument();
    ask.mockResolvedValueOnce(answer({ answer: ['Statewide answer.'], follow_ups: [] }));
    await fillAndAsk("What's the graduation rate?");
    expect(await screen.findByText('Statewide answer.')).toBeInTheDocument();
    expect(ask).toHaveBeenLastCalledWith("What's the graduation rate?", [], expect.anything(), false, expect.any(Function), null, null);
  }, PAGE_CHANGE_MS);

  it("opens the place's own Ask page from its overview, starting a new discussion", async () => {
    ask.mockResolvedValue(answer({ answer: ['Earlier answer.'] }));
    await store.dispatch(askQuestion({ question: 'What is the average class size in Claremont?', context: [] }));
    ask.mockResolvedValue(answer());
    const AskAt = () => <><AskPage /><p>At {useLocation().pathname}</p></>;
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/district/111']}>
          <Routes>
            <Route path="/district/:id" element={<PlaceAsk place={CONCORD} title="Concord" />} />
            <Route path="/district/:id/ask" element={<AskAt />} />
          </Routes>
        </MemoryRouter>
      </Provider>
    );
    // The field, with an example in it (the general one, until the district's own have loaded), and its button alone: no tip under it
    expect(screen.getByLabelText('Your question about Concord')).toHaveAttribute('placeholder', 'Try: How has enrollment changed?');
    expect(screen.queryByText(/personal details/)).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Your question about Concord'), "What is Concord's school tax rate?");
    await userEvent.click(screen.getByRole('button', { name: 'Ask' }));
    expect(await screen.findByRole('heading', { name: "What is Concord's school tax rate?" }, { timeout: 5000 })).toBeInTheDocument();
    expect(screen.getByText('At /district/111/ask')).toBeInTheDocument();
    expect(ask).toHaveBeenLastCalledWith("What is Concord's school tax rate?", [], expect.anything(), false, expect.any(Function), CONCORD, null);
    expect(store.getState().ask.turns.map(turn => turn.question)).toEqual(["What is Concord's school tax rate?"]);
  }, PAGE_CHANGE_MS);

  it('asks the example in the field when Ask is pressed with nothing typed', async () => {
    ask.mockResolvedValue(answer());
    render(
      <Provider store={store}>
        <MemoryRouter initialEntries={['/district/111']}>
          <Routes>
            <Route path="/district/:id" element={<PlaceAsk place={CONCORD} title="Concord" inline />} />
            <Route path="/district/:id/ask" element={<AskPage />} />
          </Routes>
        </MemoryRouter>
      </Provider>
    );
    expect(screen.getByLabelText('Ask a question about Concord')).toHaveAttribute('placeholder', 'Try: How has enrollment changed?');
    await userEvent.click(screen.getByRole('button', { name: 'Ask' }));
    expect(await screen.findByRole('heading', { name: 'How has enrollment changed?' }, { timeout: 5000 })).toBeInTheDocument();
    expect(ask).toHaveBeenLastCalledWith('How has enrollment changed?', [], expect.anything(), false, expect.any(Function), CONCORD, null);
  }, PAGE_CHANGE_MS);
});
