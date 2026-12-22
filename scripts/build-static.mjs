import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = join(root, 'dist');
const pages = ['index.html', 'styles.css', 'gallery.js', 'pointer.js', 'story.js', 'intro-sound.js'];
const renderFiles = ['renderer/resonance-data.js', 'renderer/project-art.js', 'renderer/statue.js', 'renderer/renderer.js'];
const assets = new Set();
const assetDirectory = join(root, 'assets');

for (const file of [...pages, 'renderer/renderer.js']) {
  const source = await readFile(join(root, file), 'utf8');
  for (const [asset] of source.matchAll(/\bassets\/[\w./-]+\.[a-z0-9]+\b/gi)) {
    assets.add(asset);
  }
}

// The gallery constructs the chapter paths from the selected chapter number.
for (const file of await readdir(assetDirectory)) {
  if (/^music-chapter-\d+\.svg$/.test(file)) assets.add('assets/' + file);
}

const files = [...pages, ...renderFiles, ...assets].sort();
for (const file of files) {
  const source = await stat(join(root, file));
  if (!source.isFile() || source.size > 25 * 1024 * 1024) {
    throw new Error('Invalid Cloudflare static asset: ' + file);
  }
}

await rm(output, { recursive: true, force: true });
for (const file of files) {
  const destination = join(output, file);
  await mkdir(dirname(destination), { recursive: true });
  await copyFile(join(root, file), destination);
}

// Browsers may keep old scripts and styles after an update. A mark made from each file's content
// gives a changed file a new address, so a reload always gets it.
let page = await readFile(join(root, 'index.html'), 'utf8');
for (const [link, attribute, file] of page.matchAll(/\b(src|href)="([\w./-]+\.(?:js|css))"/g)) {
  const mark = createHash('sha256').update(await readFile(join(root, file))).digest('hex').slice(0, 10);
  page = page.replace(link, `${attribute}="${file}?v=${mark}"`);
}
await writeFile(join(output, 'index.html'), page);
console.log(`Prepared ${files.length} files in dist.`);
