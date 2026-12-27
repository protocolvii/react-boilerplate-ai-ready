import { projectCodes } from './project-codes.mjs';
import { readFileSync, writeFileSync } from 'node:fs';
import { load } from 'js-yaml';

function readCodes(name) {
  const file = new URL(`../contracts/${name}.yaml`, import.meta.url);
  const data = load(readFileSync(file, 'utf8'));
  return (name === 'error-codes' ? projectCodes(data) : data.errors).sort((a, b) => a.errcode - b.errcode);
}

function row(values) {
  const cells = values.map(value =>
    String(value)
      .replaceAll('\\', '\\\\')
      .replaceAll('|', '\\|')
      .replace(/\r\n?|\n/g, '<br>')
  );
  return `| ${cells.join(' | ')} |`;
}

function table(errors, project = false) {
  const headers = ['errcode', 'key', '含义', 'HTTP', 'category', ...(project ? ['触发条件'] : []), 'status'];
  return [
    '<!-- prettier-ignore -->',
    row(headers),
    row(headers.map(() => '---')),
    ...errors.map(({ errcode, key, meaning, http, category, trigger, status }) => row([errcode, key, meaning, http, category, ...(project ? [trigger ?? '—'] : []), status]))
  ].join('\n');
}

const project = readCodes('error-codes');
const output = `本文件由 contracts/error-codes.yaml 生成，不要手改。生成命令为 \`npm run error-codes:build\`。

# 错误码

## 项目级

${project.length ? table(project, true) : '当前没有项目级错误码。'}

## 系统级（本项目可能使用）

以下内容来自只读快照 \`contracts/system-error-codes.yaml\`。业务失败一律使用项目级码，不得用系统级码代替。

${table(readCodes('system-error-codes'))}
`;

const file = new URL('../docs/error-codes.md', import.meta.url);
if (process.argv.includes('--check')) {
  let actual;
  try {
    actual = readFileSync(file, 'utf8');
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  if (actual !== output) {
    const lines = actual?.split('\n') ?? [];
    const expected = output.split('\n');
    let index = 0;
    while (lines[index] === expected[index]) index++;
    console.error(`docs/error-codes.md:${index + 1} 实际 ${JSON.stringify(lines[index]) ?? '文件结束或缺失'}，期望 ${JSON.stringify(expected[index]) ?? '文件结束'}。请运行 npm run error-codes:build`);
    process.exitCode = 1;
  }
} else {
  writeFileSync(file, output);
}
