import { getErrorMessage } from '@/utils/error';

// hahoorequest 用 status 0 表示未收到响应，网络错误也会带 errcode。
export const isWriteResultUnknown = err => err?.status === 0;

export function getWriteErrorMessage(err) {
  if (isWriteResultUnknown(err)) return '未能确认本次保存结果，请刷新列表核实后再操作。';
  if (err?.errcode === 100003 && !err.errmsg) return '设备检测中，禁止修改或删除';
  return getErrorMessage(err);
}
