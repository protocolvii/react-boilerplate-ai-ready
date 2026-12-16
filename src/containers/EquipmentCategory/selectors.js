import { createSelector } from 'reselect';

export const selectEquipmentCategory = state => state.equipmentCategory;

// 目录已按名称排序。按上级分组后迭代遍历，避免深层目录递归溢出。
export const selectEquipmentCategoryList = createSelector(
  state => selectEquipmentCategory(state).items,
  items => {
    const children = new Map();
    for (const item of items) {
      if (!children.has(item.parent_id)) children.set(item.parent_id, []);
      children.get(item.parent_id).push(item);
    }
    const rows = [];
    const stack = [{ id: 0, path: '', depth: -1, name: '顶层' }];
    while (stack.length) {
      const parent = stack.pop();
      if (parent.id) rows.push(parent);
      const group = children.get(parent.id) ?? [];
      for (let i = group.length - 1; i >= 0; i--) {
        const child = group[i];
        stack.push({ ...child, parentName: parent.name, depth: parent.depth + 1, path: parent.id ? parent.path + ' / ' + child.name : child.name });
      }
    }
    return rows;
  }
);

export function parentOptions(rows, id) {
  if (!id) return rows;
  const blocked = new Set([id]);
  return rows.filter(row => {
    if (blocked.has(row.parent_id)) blocked.add(row.id);
    return !blocked.has(row.id);
  });
}
