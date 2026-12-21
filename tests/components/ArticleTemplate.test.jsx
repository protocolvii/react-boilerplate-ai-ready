import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Provider } from 'react-redux';
import { MemoryRouter, useLocation, useNavigate } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { request } from '@/utils/api';
import Article from '../../docs/templates/redux/integration/index.js';
import reducer from '../../docs/templates/redux/requestId/reducer.js';
import { createArticleStore } from '../unit/fixtures/redux-templates.js';

vi.mock('@/utils/api', () => ({ request: vi.fn() }));
vi.mock('@/components', async () => ({
  ConfirmDialog: (await import('@/components/ConfirmDialog')).default,
  Pagination: (await import('@/components/Pagination')).default
}));

function mount(path = '/?page=3&per_page=10&name=alpha&keep=1') {
  function Probe() {
    const { search } = useLocation();
    const navigate = useNavigate();
    return (
      <>
        <output data-testid="article-query">{search}</output>
        <button type="button" onClick={() => navigate('/?page=3&per_page=10&name=beta')}>
          同页换筛选
        </button>
      </>
    );
  }
  render(
    <Provider store={createArticleStore(reducer)}>
      <MemoryRouter initialEntries={[path]}>
        <Article />
        <Probe />
      </MemoryRouter>
    </Provider>
  );
}

const response = (page, total, name = 'alpha') => ({
  body: {
    page,
    per_page: 10,
    page_count: Math.ceil(total / 10),
    record_count: total,
    items: Array.from({ length: Math.max(0, Math.min(10, total - (page - 1) * 10)) }, (_, i) => ({
      id: (page - 1) * 10 + i + 1,
      name: `${name} ${(page - 1) * 10 + i + 1}`
    }))
  }
});

const getQueries = () => request.mock.calls.filter(([options]) => options.method === 'GET').map(([options]) => options.qs);

it.each([
  [9, 1, 'alpha 1'],
  [20, 2, 'alpha 11'],
  [0, 1, '暂无文章']
])('删除后剩 %i 条时刷新再回第 %i 页', async (remaining, expectedPage, expectedText) => {
  let total = 21;
  request.mockImplementation(async ({ method, qs }) => {
    if (method === 'DELETE') {
      total = remaining;
      return { status: 204 };
    }
    return response(qs.page, total, qs.name);
  });
  const user = userEvent.setup();
  mount();
  await user.click(await screen.findByRole('button', { name: '删除', exact: true }));
  await user.click(screen.getByRole('button', { name: '确认', exact: true }));
  await waitFor(() => expect(getQueries()).toEqual([3, 3, expectedPage].map(page => ({ page, per_page: 10, name: 'alpha' }))));
  await waitFor(() => expect(screen.getByText(expectedText)).toBeVisible());
  expect(screen.getByTestId('article-query')).toHaveTextContent(`?page=${expectedPage}&per_page=10&name=alpha&keep=1`);
});

it('第 1 页删空不重复请求', async () => {
  request.mockResolvedValueOnce(response(1, 1)).mockResolvedValueOnce({ status: 204 }).mockResolvedValueOnce(response(1, 0));
  const user = userEvent.setup();
  mount('/?page=1&per_page=10&name=alpha');
  await user.click(await screen.findByRole('button', { name: '删除', exact: true }));
  await user.click(screen.getByRole('button', { name: '确认', exact: true }));
  expect(await screen.findByText('暂无文章')).toBeVisible();
  expect(screen.getByTestId('article-query')).toHaveTextContent('?page=1&per_page=10&name=alpha');
  expect(getQueries()).toEqual([1, 1].map(page => ({ page, per_page: 10, name: 'alpha' })));
});

it('同页换筛选后，晚到的旧响应不会让当前页回退', async () => {
  let settleOld;
  request.mockImplementation(({ qs }) =>
    qs.name === 'alpha'
      ? new Promise(resolve => {
          settleOld = resolve;
        })
      : Promise.resolve(response(qs.page, 21, qs.name))
  );
  const user = userEvent.setup();
  mount();
  await waitFor(() => expect(settleOld).toBeTypeOf('function'));
  await user.click(screen.getByRole('button', { name: '同页换筛选' }));
  expect(await screen.findByText('beta 21')).toBeVisible();
  await act(async () => settleOld(response(3, 9)));
  expect(screen.getByText('beta 21')).toBeVisible();
  expect(screen.getByTestId('article-query')).toHaveTextContent('?page=3&per_page=10&name=beta');
  expect(getQueries()).toEqual(['alpha', 'beta'].map(name => ({ page: 3, per_page: 10, name })));
});
