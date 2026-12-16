import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import { Helmet } from 'react-helmet-async';
import { Folder, CornerDownRight, Plus, RefreshCw } from 'lucide-react';
import { z } from 'zod';
import { toast } from 'sonner';
import { StandardAdminLayout } from '@/design-system/layouts';
import { PageHeader, PageContent, PageSection, DataTable, ConfirmDialog, EmptyState } from '@/components';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Field, FieldLabel, FieldError } from '@/components/ui/field';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { getErrorMessage } from '@/utils/error';
import { getEquipmentCategoryList, createEquipmentCategory, updateEquipmentCategory, deleteEquipmentCategory, initData } from './actions';
import { parentOptions, selectEquipmentCategory, selectEquipmentCategoryList } from './selectors';

const categoryName = z
  .string()
  .trim()
  .min(1, '请输入分类名称')
  .refine(value => [...value].length <= 200, '分类名称不能超过 200 个字符');

function Editor({ item, rows, onClose, onSave }) {
  const [name, setName] = useState(item.name);
  const [parent, setParent] = useState(String(item.parent_id));
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  async function submit(event) {
    event.preventDefault();
    if (pending) return;
    const result = categoryName.safeParse(name);
    if (!result.success) {
      setError(result.error.issues[0].message);
      return;
    }
    const body = { name: result.data, parent_id: Number(parent) };
    setPending(true);
    try {
      await onSave(item.id ? updateEquipmentCategory(item.id, body) : createEquipmentCategory(body));
    } finally {
      setPending(false);
    }
  }
  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open && !pending) onClose();
      }}
    >
      <DialogContent className="min-w-0" showCloseButton={!pending}>
        <DialogHeader>
          <DialogTitle>{item.id ? '编辑分类' : '新增分类'}</DialogTitle>
          <DialogDescription>{item.id ? '更换上级时，所有子分类将随之移动。' : '选择顶层或已有分类作为上级。'}</DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={submit} className="min-w-0 space-y-4">
          <Field className="gap-2">
            <FieldLabel htmlFor="category-name">分类名称</FieldLabel>
            <Input
              id="category-name"
              required
              disabled={pending}
              value={name}
              onChange={e => {
                setName(e.target.value);
                setError('');
              }}
              aria-invalid={!!error}
              aria-describedby={error ? 'name-error' : undefined}
            />
            <div className="min-h-4">
              <FieldError id="name-error" className="text-xs leading-4">
                {error}
              </FieldError>
            </div>
          </Field>
          <Field className="gap-2">
            <FieldLabel htmlFor="category-parent">上级分类</FieldLabel>
            <Select disabled={pending} value={parent} onValueChange={setParent}>
              <SelectTrigger id="category-parent" className="w-full min-w-0">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0">顶层</SelectItem>
                {parentOptions(rows, item.id).map(row => (
                  <SelectItem key={row.id} value={String(row.id)}>
                    {row.path}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
              取消
            </Button>
            <Button type="submit" disabled={pending}>
              {pending ? '保存中…' : '保存'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function EquipmentCategory() {
  const dispatch = useDispatch();
  const { isFetching, error } = useSelector(selectEquipmentCategory);
  const rows = useSelector(selectEquipmentCategoryList);
  const [editor, setEditor] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const active = useRef(false);
  const refresh = useCallback(() => dispatch(getEquipmentCategoryList()).catch(() => {}), [dispatch]);
  useEffect(() => {
    active.current = true;
    refresh();
    return () => {
      active.current = false;
      dispatch(initData());
    };
  }, [refresh, dispatch]);
  async function save(action) {
    try {
      await dispatch(action);
    } catch (rejected) {
      if (!active.current) return;
      const err = rejected.failure?.err;
      if (err?.status >= 400 && err.status < 500) {
        toast.error(getErrorMessage(err));
        return;
      }
      toast.warning('操作结果未知，请刷新目录核实后再操作');
      setEditor(null);
      return;
    }
    if (!active.current) return;
    toast.success(deleting ? '分类已删除' : '分类已保存');
    setEditor(null);
    refresh();
  }
  const columns = [
    {
      key: 'name',
      header: '分类名称',
      render: row => (
        <div className="flex items-center gap-2 font-medium whitespace-normal break-all" style={{ paddingInlineStart: Math.min(row.depth, 6) * 16 }}>
          {row.depth ? <CornerDownRight className="size-4 shrink-0 text-muted-foreground" /> : <Folder className="size-4 shrink-0 text-primary" />}
          <span>
            {row.name}
            <span className="block text-xs text-muted-foreground sm:hidden">上级分类：{row.parentName}</span>
          </span>
        </div>
      )
    },
    { key: 'parentName', header: '上级分类', className: 'hidden sm:table-cell whitespace-normal break-all text-muted-foreground' },
    {
      key: 'actions',
      header: '操作',
      className: 'w-28 text-right',
      render: row => (
        <>
          <Button variant="ghost" size="sm" onClick={() => setEditor(row)}>
            编辑
          </Button>
          <Button variant="ghost" size="sm" className="text-destructive" onClick={() => setDeleting(row)}>
            删除
          </Button>
        </>
      )
    }
  ];
  return (
    <StandardAdminLayout>
      <Helmet title="设备分类管理" />
      <PageHeader
        breadcrumb={[{ name: '设备管理' }, { name: '设备分类' }]}
        title="设备分类管理"
        actions={
          <>
            <Button variant="outline" size="icon" aria-label="刷新目录" disabled={isFetching} onClick={refresh}>
              <RefreshCw />
            </Button>
            <Button disabled={isFetching || !!error} onClick={() => setEditor({ name: '', parent_id: 0 })}>
              <Plus />
              新增分类
            </Button>
          </>
        }
      />
      <PageContent>
        <PageSection>
          {error ? (
            <EmptyState title="分类加载失败" description={error} actions={<Button onClick={refresh}>重试</Button>} />
          ) : (
            <DataTable className="min-w-0" caption="设备分类目录" columns={columns} rows={rows} loading={isFetching} emptyTitle="暂无设备分类" />
          )}
        </PageSection>
      </PageContent>
      {editor && <Editor item={editor} rows={rows} onClose={() => setEditor(null)} onSave={save} />}
      {deleting && (
        <ConfirmDialog
          open
          title="删除分类"
          description={'确定删除“' + deleting.path + '”吗？有子分类或被设备引用时无法删除。'}
          confirmLabel="确认删除"
          onOpenChange={open => {
            if (!open) setDeleting(null);
          }}
          onConfirm={() => save(deleteEquipmentCategory(deleting.id))}
        />
      )}
    </StandardAdminLayout>
  );
}
