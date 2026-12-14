import React, { useId } from 'react';
import { useDispatch } from 'react-redux';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Field, FieldLabel, FieldError } from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { getErrorMessage } from '@/utils/error';
import { createEquipment, updateEquipment } from './actions';

const schema = z.object({
  code: z.string().trim().min(1, '请输入设备编号'),
  name: z.string().trim().min(1, '请输入设备名称'),
  status: z.union([z.literal(0), z.literal(1)])
});

export default function EquipmentEditor({ item, onClose, onSaved, onSaveFailure }) {
  const prefix = useId();
  const dispatch = useDispatch();
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting }
  } = useForm({
    resolver: zodResolver(schema),
    defaultValues: { code: item.code ?? '', name: item.name ?? '', status: item.status ?? 1 }
  });
  const submit = handleSubmit(async values => {
    try {
      await dispatch(item.id ? updateEquipment(item.id, values) : createEquipment(values));
    } catch (rejected) {
      if (item.id) onSaveFailure();
      const err = rejected.failure?.err;
      if (err?.errcode === 100002) setError('code', { type: 'server', message: getErrorMessage(err) }, { shouldFocus: true });
      else toast.error(getErrorMessage(err));
      return;
    }
    toast.success(item.id ? '设备已更新' : '设备已新增');
    onSaved();
  });
  return (
    <Dialog
      open
      onOpenChange={open => {
        if (!open && !isSubmitting) onClose();
      }}
    >
      <DialogContent showCloseButton={!isSubmitting}>
        <DialogHeader>
          <DialogTitle>{item.id ? '编辑设备' : '新增设备'}</DialogTitle>
          <DialogDescription>填写设备编号和名称，并设置启用状态。</DialogDescription>
        </DialogHeader>
        <form noValidate onSubmit={submit} className="space-y-3">
          {[
            ['code', '设备编号'],
            ['name', '设备名称']
          ].map(([key, label]) => {
            const id = prefix + key;
            return (
              <Field key={key} className="gap-2">
                <FieldLabel htmlFor={id}>{label}</FieldLabel>
                <div className="space-y-1">
                  <Input {...register(key)} id={id} readOnly={isSubmitting} aria-required aria-invalid={!!errors[key]} aria-describedby={errors[key] ? id + '-error' : undefined} />
                  <div className="min-h-4">
                    <FieldError id={id + '-error'} className="text-xs leading-4" errors={[errors[key]]} />
                  </div>
                </div>
              </Field>
            );
          })}
          <Field orientation="horizontal">
            <FieldLabel htmlFor={prefix + 'status'}>启用设备</FieldLabel>
            <Controller
              control={control}
              name="status"
              render={({ field }) => <Switch id={prefix + 'status'} ref={field.ref} name={field.name} onBlur={field.onBlur} checked={field.value === 1} onCheckedChange={checked => field.onChange(Number(checked))} disabled={isSubmitting} />}
            />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" disabled={isSubmitting} onClick={onClose}>
              取消
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? '保存中…' : '保存'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
