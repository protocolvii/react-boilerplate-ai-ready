import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useSelector, useDispatch } from 'react-redux';
import { Plus } from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';
import { StandardAdminLayout } from '@/design-system/layouts';
import { PageHeader, PageContent, PageSection, SearchToolbar, DataTable, Pagination, ConfirmDialog, StatusIndicator } from '@/components';
import { Select, SelectTrigger, SelectContent, SelectItem, SelectValue } from '@/components/ui/select';
import { Button } from '@/components/ui/button';
import { clearEquipmentList, deleteEquipment, getEquipmentList } from './actions';
import { selectEquipmentList } from './selectors';
import EquipmentEditor from './edit';

function readQuery(params) {
  const page = Number(params.get('page'));
  const perPage = Number(params.get('per_page'));
  const status = params.get('status');
  const keyword = params.get('keyword')?.trim();
  return { page: Number.isSafeInteger(page) && page > 0 ? page : 1, per_page: [10, 20, 50, 100].includes(perPage) ? perPage : 10, ...(keyword ? { keyword } : {}), ...(['0', '1'].includes(status) ? { status: Number(status) } : {}) };
}

export default function Equipment() {
  const dispatch = useDispatch();
  const [params, setParams] = useSearchParams();
  const query = useMemo(() => readQuery(params), [params]);
  const [draft, setDraft] = useState(query.keyword ?? '');
  const [editor, setEditor] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [revision, setRevision] = useState(0);
  const data = useSelector(selectEquipmentList);
  const refresh = () => setRevision(value => value + 1);
  useEffect(() => {
    setDraft(query.keyword ?? '');
  }, [query.keyword]);
  useEffect(() => {
    const corrected = new URLSearchParams(params);
    for (const key of ['page', 'per_page', 'status', 'keyword']) {
      if (!params.has(key)) continue;
      if (query[key] === undefined) corrected.delete(key);
      else corrected.set(key, query[key]);
    }
    if (corrected.toString() !== params.toString()) {
      setParams(corrected, { replace: true });
      return;
    }
    dispatch(getEquipmentList(query)).catch(() => {});
    return () => {
      dispatch(clearEquipmentList());
    };
  }, [dispatch, params, query, revision, setParams]);
  useEffect(() => {
    if (data.page > Math.max(1, data.page_count)) setParams({ ...query, page: Math.max(1, data.page_count) }, { replace: true });
  }, [data, query, setParams]);

  function search(changes) {
    const next = { ...query, ...changes, page: 1 };
    if (!next.keyword) delete next.keyword;
    if (next.status === 'all') delete next.status;
    setParams(next);
    refresh();
  }

  const columns = [
    { key: 'code', header: '设备编号', className: 'font-mono' },
    { key: 'name', header: '名称', className: 'font-medium' },
    {
      key: 'status',
      header: '状态',
      render: row => (
        <div className="flex gap-2">
          <StatusIndicator tone={row.status ? 'success' : 'neutral'} label={row.status ? '启用' : '停用'} />
          {!!row.is_testing && <StatusIndicator tone="info" label="检测中" />}
        </div>
      )
    },
    { key: 'last_test_time', header: '最后检测时间', render: row => (row.last_test_time ? format(new Date(row.last_test_time), 'yyyy-MM-dd HH:mm:ss') : '—') },
    {
      key: 'actions',
      header: '操作',
      className: 'text-right',
      render: row => (
        <>
          <Button size="sm" variant="ghost" disabled={!!row.is_testing} onClick={() => setEditor(row)}>
            编辑
          </Button>
          <Button size="sm" variant="ghost" className="text-destructive" disabled={!!row.is_testing} onClick={() => setRemoving(row)}>
            删除
          </Button>
        </>
      )
    }
  ];
  return (
    <StandardAdminLayout>
      <PageHeader
        title="设备管理"
        actions={
          <Button onClick={() => setEditor({})}>
            <Plus />
            新增设备
          </Button>
        }
      />
      <PageContent>
        <PageSection>
          <div className="space-y-4">
            <SearchToolbar value={draft} onChange={setDraft} placeholder="搜索设备名称或编号" onSubmit={() => search({ keyword: draft.trim() })}>
              <Select value={String(query.status ?? 'all')} onValueChange={status => search({ status })}>
                <SelectTrigger aria-label="设备状态" className="w-32">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部状态</SelectItem>
                  <SelectItem value="1">启用</SelectItem>
                  <SelectItem value="0">停用</SelectItem>
                </SelectContent>
              </Select>
              <Button
                variant="ghost"
                type="button"
                onClick={() => {
                  setDraft('');
                  search({ keyword: '', status: 'all' });
                }}
              >
                重置
              </Button>
            </SearchToolbar>
            {data.failed ? (
              <div role="alert" className="flex items-center justify-center gap-3 py-10">
                {data.error}
                <Button variant="outline" onClick={refresh}>
                  重试
                </Button>
              </div>
            ) : (
              <DataTable columns={columns} rows={data.items} loading={data.isFetching} caption="设备列表" emptyTitle={query.keyword || query.status !== undefined ? '没有符合条件的设备' : '暂无设备'} />
            )}
            {data.page !== undefined && <Pagination page={data.page} perPage={data.per_page} total={data.record_count} onChange={(page, per_page) => setParams({ ...query, page, per_page })} />}
          </div>
        </PageSection>
      </PageContent>
      {editor && (
        <EquipmentEditor
          item={editor}
          onSaveFailure={refresh}
          onClose={() => setEditor(null)}
          onSaved={() => {
            if (!editor.id) {
              setDraft('');
              setParams({ page: 1, per_page: query.per_page });
            }
            setEditor(null);
            refresh();
          }}
        />
      )}
      {removing && (
        <ConfirmDialog
          open
          title="删除设备"
          description={`确定删除「${removing.name}」（${removing.code}）吗？`}
          confirmLabel="删除"
          getErrorMessage={rejected => {
            const err = rejected?.failure?.err;
            if (err?.errcode === 100003) return err.errmsg || '设备检测中，禁止删除';
          }}
          onOpenChange={open => {
            if (!open) setRemoving(null);
          }}
          onConfirm={async () => {
            try {
              await dispatch(deleteEquipment(removing.id));
            } finally {
              refresh();
            }
            toast.success('设备已删除');
          }}
        />
      )}
    </StandardAdminLayout>
  );
}
