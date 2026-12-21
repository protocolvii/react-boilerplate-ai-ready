// 复制到 src/containers/Article/index.js，与所选模板四文件同级。快速切换查询时选 requestId。
import React, { useEffect, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';
import { ConfirmDialog, Pagination } from '@/components';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { clearError, deleteArticle, getArticleList } from './actions';
import { selectArticleList, selectDeleting, selectError } from './selectors';

function SearchForm({ name, onSearch }) {
  const [draft, setDraft] = useState(name);
  return (
    <form
      className="flex gap-2"
      onSubmit={event => {
        event.preventDefault();
        onSearch(draft.trim());
      }}
    >
      <Input aria-label="文章名称" value={draft} onChange={event => setDraft(event.target.value)} />
      <Button type="submit">搜索</Button>
    </form>
  );
}

export default function Article() {
  const dispatch = useDispatch();
  const { items, isFetching, failed, record_count } = useSelector(selectArticleList);
  const error = useSelector(selectError);
  const deleting = useSelector(selectDeleting);
  const [target, setTarget] = useState(null);
  const [revision, setRevision] = useState(0);
  const refresh = () => setRevision(value => value + 1);
  const [params, setParams] = useSearchParams();
  const name = params.get('name') || '';
  const rawPage = Number(params.get('page'));
  const page = Number.isSafeInteger(rawPage) && rawPage > 0 ? rawPage : 1;
  const size = Number(params.get('per_page'));
  const perPage = [10, 20, 50, 100].includes(size) ? size : 10;

  useEffect(() => {
    let active = true;
    dispatch(getArticleList({ name, page, per_page: perPage }))
      .then(({ success }) => {
        const data = success.res.body;
        // 只根据当前查询的成功响应导航；同页切换筛选时，页码相同也可能是旧响应。
        if (!active || data.page !== page || !Number.isSafeInteger(data.page_count) || data.page_count < 0) return;
        const lastPage = Math.max(1, data.page_count);
        if (page > lastPage) {
          setParams(
            current => {
              const next = new URLSearchParams(current);
              next.set('page', String(lastPage));
              return next;
            },
            { replace: true }
          );
        }
      })
      .catch(() => {
        // 失败视图和通知分别由 failed 和 error 驱动。
      });
    return () => {
      active = false;
    };
  }, [dispatch, name, page, perPage, revision, setParams]);

  useEffect(() => {
    if (!error) return;
    toast.error(error);
    dispatch(clearError());
  }, [dispatch, error]);

  function changeQuery(nextPage, nextSize, nextName = name) {
    const next = new URLSearchParams(params);
    next.set('page', String(nextSize === perPage ? nextPage : 1));
    next.set('per_page', String(nextSize));
    if (nextName) next.set('name', nextName);
    else next.delete('name');
    setParams(next);
  }

  // ConfirmDialog 等待此 Promise，期间禁用确认按钮，失败时保留弹窗供重试。
  async function remove() {
    await dispatch(deleteArticle(target.id));
    refresh();
  }

  return (
    <main className="space-y-4">
      <SearchForm key={name} name={name} onSearch={value => changeQuery(1, perPage, value)} />
      {isFetching ? (
        <p role="status">加载中…</p>
      ) : failed ? (
        <p role="alert">
          加载失败 <Button onClick={refresh}>重试</Button>
        </p>
      ) : (
        <>
          {items.length === 0 ? (
            <p>暂无文章</p>
          ) : (
            <ul>
              {items.map(item => (
                <li key={item.id} className="flex items-center justify-between">
                  {item.name}
                  <Button disabled={deleting} onClick={() => setTarget(item)}>
                    删除
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <Pagination page={page} perPage={perPage} total={record_count} onChange={changeQuery} />
        </>
      )}
      <ConfirmDialog
        open={target !== null}
        onOpenChange={open => {
          if (!open) setTarget(null);
        }}
        title="删除文章"
        description={`确认删除《${target?.name}》吗？`}
        onConfirm={remove}
      />
    </main>
  );
}
