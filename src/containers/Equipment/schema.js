import { z } from 'zod';

export const schema = z.object({
  code: z
    .string()
    .trim()
    .min(1, '请输入设备编号')
    .refine(value => [...value].length <= 64, '设备编号不能超过 64 个字符'),
  name: z
    .string()
    .trim()
    .min(1, '请输入设备名称')
    .refine(value => [...value].length <= 100, '设备名称不能超过 100 个字符'),
  status: z.union([z.literal(0), z.literal(1)])
});
