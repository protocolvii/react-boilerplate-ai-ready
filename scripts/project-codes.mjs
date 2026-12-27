// 同步文件保持后端原始映射，展示及校验时转换为与系统快照一致的行。
export function projectCodes(table) {
  if (!table || typeof table !== 'object' || Array.isArray(table)) throw new Error('项目错误码必须按名称登记');
  return Object.entries(table).map(([key, row]) => ({
    ...row,
    key,
    meaning: row.message,
    category: row.category ?? 'AUTH',
    status: row.status ?? 'active'
  }));
}
