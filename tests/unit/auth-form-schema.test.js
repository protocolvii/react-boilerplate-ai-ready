import { describe, expect, it } from 'vitest';
import { loginSchema, changePasswordSchema } from '@/containers/Auth/schema';

describe('账号表单校验', () => {
  it('登录拒绝缺失账号和密码，用户名原样提交，密码保持原值', () => {
    expect(loginSchema.safeParse({ username: ' ', password: '' }).success).toBe(false);
    expect(loginSchema.parse({ username: ' admin ', password: ' password ' })).toEqual({ username: ' admin ', password: ' password ' });
  });
  it.each([{ oldpassword: '' }, { oldpassword: 'x'.repeat(1025) }, { password: 'x'.repeat(1025), repassword: 'x'.repeat(1025) }, { repassword: '' }, { repassword: 'other-password' }])('修改密码拒绝必填、长度和两次不一致：%o', change => {
    expect(changePasswordSchema.safeParse({ oldpassword: 'old', password: 'newpass', repassword: 'newpass', ...change }).success).toBe(false);
  });
  it('接受单字符新密码，不去除新密码中的空格', () => {
    expect(changePasswordSchema.safeParse({ oldpassword: 'x', password: ' ', repassword: ' ' }).success).toBe(true);
    const values = { oldpassword: 'old', password: ' pass ', repassword: ' pass ' };
    expect(changePasswordSchema.parse(values)).toEqual(values);
  });
});

it('按 Unicode 码点计算账号和密码长度', () => {
  const valid = { username: '名'.repeat(100), password: '🔑'.repeat(1024) };
  expect(loginSchema.parse(valid)).toEqual(valid);
  expect(loginSchema.safeParse({ ...valid, username: valid.username + 'x' }).success).toBe(false);
  expect(loginSchema.safeParse({ ...valid, password: valid.password + 'x' }).success).toBe(false);
});
