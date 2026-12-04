import { readFile, mkdir, writeFile } from 'node:fs/promises';

const html = await readFile(new URL('../dist/index.html', import.meta.url));
for (const route of ['tool', 'legal']) {
  const dir = new URL(`../dist/${route}/`, import.meta.url);
  await mkdir(dir, { recursive: true });
  await Promise.all([
    writeFile(new URL(`../dist/${route}.html`, import.meta.url), html),
    writeFile(new URL('index.html', dir), html),
  ]);
}
