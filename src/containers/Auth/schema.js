import { z } from 'zod';

const field = (message, max = 1024) =>
  z
    .string()
    .min(1, message)
    .refine(value => [...value].length <= max, `最多 ${max} 个字符`);
export const loginSchema = z.object({ username: field('请输入用户名', 100), password: field('请输入密码') });
export const changePasswordSchema = z
  .object({ oldpassword: field('请输入原密码'), password: field('请输入新密码'), repassword: field('请再次输入新密码') })
  .refine(values => values.password === values.repassword, { path: ['repassword'], message: '两次密码输入不一致' });
