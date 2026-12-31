/**
 * Works out what a deployment has to send, so that a release uploads only changed files.
 *
 *   node --experimental-strip-types scripts/deploy/stage.ts <dist> <old manifest> <out>
 *
 * A manifest has one "<sha256>  <path>" line per published file. The output is a list of batches,
 * <out>/01, <out>/02 and so on, each with the manifest that is true once the batch is uploaded
 * (<out>/01.manifest). An interrupted upload therefore continues where it stopped.
 * <out>/delete.txt lists the files that are no longer part of the site.
 */
import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export type Manifest = Map<string, string>;

// These names end up in FTP commands, so anything unusual stops the deployment.
const SAFE_PATH = /^(?!.*(?:^|\/)\.)[\w.@-]+(?:\/[\w.@-]+)*$/;

export function parseManifest(text: string): Manifest {
  const manifest: Manifest = new Map();
  for (const line of text.split('\n').filter(Boolean)) {
    const [, hash, path] = /^([0-9a-f]{64}) {2}(.+)$/.exec(line) ?? [];
    if (!hash || !path || !SAFE_PATH.test(path)) throw new Error(`Bad manifest line: ${line}`);
    manifest.set(path, hash);
  }
  return manifest;
}

export const formatManifest = (manifest: Manifest): string =>
  [...manifest].map(([path, hash]) => `${hash}  ${path}\n`).join('');

/** Assets go before the pages that need them, and the home page last. */
const order = (path: string) => (path === 'index.html' ? 2 : path.endsWith('.html') ? 1 : 0);

export function plan(old: Manifest, next: Manifest, batchSize: number) {
  const changed = [...next.keys()]
    .filter((path) => old.get(path) !== next.get(path))
    .sort((a, b) => order(a) - order(b) || (a < b ? -1 : 1));
  const published: Manifest = new Map(old);
  const batches = [];
  for (let i = 0; i < changed.length; i += batchSize) {
    const paths = changed.slice(i, i + batchSize);
    for (const path of paths) published.set(path, next.get(path) ?? '');
    batches.push({ paths, manifest: new Map(published) });
  }
  return { batches, removed: [...old.keys()].filter((path) => !next.has(path)).sort() };
}

function main([dist, oldManifest, out]: string[]) {
  if (!dist || !oldManifest || !out) throw new Error('Usage: stage.ts <dist> <old manifest> <out>');
  const next: Manifest = new Map();
  for (const entry of readdirSync(dist, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = join(entry.parentPath, entry.name);
    const path = file.slice(join(dist, '/').length);
    if (!SAFE_PATH.test(path)) throw new Error(`Unexpected file name: ${path}`);
    next.set(path, createHash('sha256').update(readFileSync(file)).digest('hex'));
  }
  const { batches, removed } = plan(parseManifest(readFileSync(oldManifest, 'utf8')), next, 4000);
  rmSync(out, { recursive: true, force: true });
  mkdirSync(out, { recursive: true });
  batches.forEach(({ paths, manifest }, i) => {
    const name = String(i + 1).padStart(2, '0');
    for (const path of paths) {
      const target = join(out, name, path);
      mkdirSync(dirname(target), { recursive: true });
      copyFileSync(join(dist, path), target);
    }
    writeFileSync(join(out, `${name}.manifest`), formatManifest(manifest));
  });
  writeFileSync(join(out, 'final.manifest'), formatManifest(next));
  writeFileSync(join(out, 'delete.txt'), removed.map((path) => `rm -f "${path}"\n`).join(''));
  const count = batches.reduce((sum, b) => sum + b.paths.length, 0);
  console.log(`${next.size} files, ${count} to upload, ${removed.length} to delete`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) main(process.argv.slice(2));
