import { readFile, mkdir, writeFile } from 'node:fs/promises';

const html = await readFile(new URL('../dist/index.html', import.meta.url));
const notFound = html.toString()
  .replace('<title>Ari Plot Intelligence · Bangkok zoning and massing</title>',
    '<title>Page not found · Ari Plot Intelligence</title>')
  .replace('<div id="root"></div>',
    '<div id="root"><main id="main" class="nf"><div class="nf-n" aria-hidden="true">404</div><h1>This plot is off the map.</h1><p>The page you asked for doesn’t exist or has moved.</p><a class="btn" href="/">Back to the start</a></main></div>');
await writeFile(new URL('../dist/404.html', import.meta.url), notFound);
for (const route of ['tool', 'legal']) {
  const dir = new URL(`../dist/${route}/`, import.meta.url);
  await mkdir(dir, { recursive: true });
  await Promise.all([
    writeFile(new URL(`../dist/${route}.html`, import.meta.url), html),
    writeFile(new URL('index.html', dir), html),
  ]);
}
