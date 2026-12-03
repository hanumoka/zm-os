import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import yazl from 'yazl';
import type { GameBundleLimits } from '@zm/platform-contracts';
import { GameBundleError, readGameBundle } from './game-bundle';

interface Entry { path: string; data?: Buffer; mode?: number }
const html = Buffer.from('<!doctype html><title>game</title>');
const limits: GameBundleLimits = { zipBytes: 64 * 1024, expandedBytes: 32 * 1024, fileBytes: 16 * 1024, files: 8, pathLength: 60 };
let folder = '';
let count = 0;
beforeAll(async () => { folder = await mkdtemp(path.join(tmpdir(), 'zm-game-bundle-')); });
afterAll(async () => { await rm(folder, { recursive: true, force: true }); });

/** Builds a ZIP without the CLI path checks, so rejected shapes can be produced. */
async function zip(entries: Entry[]): Promise<string> {
  const archive = new yazl.ZipFile();
  for (const entry of entries) {
    if (entry.path.endsWith('/')) archive.addEmptyDirectory(entry.path.slice(0, -1));
    else archive.addBuffer(entry.data ?? Buffer.from('x'), entry.path, { mode: entry.mode ?? 0o100644 });
  }
  archive.end();
  const chunks: Buffer[] = [];
  for await (const chunk of archive.outputStream) chunks.push(chunk as Buffer);
  const file = path.join(folder, `bundle-${++count}.zip`);
  await writeFile(file, Buffer.concat(chunks));
  return file;
}
async function rejection(file: string, custom: GameBundleLimits = limits): Promise<GameBundleError> {
  const error: unknown = await readGameBundle(file, { limits: custom }).then(() => undefined, (reason: unknown) => reason);
  expect(error).toBeInstanceOf(GameBundleError);
  return error as GameBundleError;
}

describe('game bundle structure (DEC-0264)', () => {
  it('accepts a root index.html without manifest.json', async () => {
    const result = await readGameBundle(await zip([{ path: 'index.html', data: html }, { path: 'js/game.js', data: Buffer.from('1') }]), { limits });
    expect(result.files.map(file => file.path).sort()).toEqual(['index.html', 'js/game.js']);
  });
  it('keeps manifest.json as an ordinary file and never parses it', async () => {
    const result = await readGameBundle(await zip([{ path: 'index.html', data: html }, { path: 'manifest.json', data: Buffer.from('{not json') }]), { limits });
    expect(result.files.some(file => file.path === 'manifest.json')).toBe(true);
  });
  it('tells the user to zip the folder contents when index.html is one folder down', async () => {
    const error = await rejection(await zip([{ path: 'my-game/' }, { path: 'my-game/index.html', data: html }]));
    expect(error.code).toBe('BUNDLE_INVALID');
    expect(error.message).toContain('폴더 안의 파일을 골라 압축하세요');
  });
  it('rejects a bundle without any index.html', async () => {
    expect((await rejection(await zip([{ path: 'main.html', data: html }]))).message).toContain('index.html');
  });
  it('accepts a Godot web export file set', async () => {
    const files = ['index.html', 'index.js', 'index.wasm', 'index.pck', 'index.audio.worklet.js', 'index.png'];
    await expect(readGameBundle(await zip(files.map(name => ({ path: name, data: name === 'index.html' ? html : Buffer.from(name) }))), { limits })).resolves.toMatchObject({ files: expect.any(Array) });
  });
  it('accepts a Unity web build file set including compressed files', async () => {
    const files = ['index.html', 'Build/g.loader.js', 'Build/g.data', 'Build/g.framework.js.gz', 'Build/g.wasm.br', 'Build/g.data.unityweb', 'TemplateData/style.css', 'audio/theme.ogg'];
    const result = await readGameBundle(await zip(files.map(name => ({ path: name, data: name === 'index.html' ? html : Buffer.from(name) }))), { limits });
    expect(result.files).toHaveLength(files.length);
  });
  it.each(['tool.exe', 'Build/tool.exe.gz', 'run.sh', 'lib.dll'])('rejects executables and names the file: %s', async name => {
    const error = await rejection(await zip([{ path: 'index.html', data: html }, { path: name }]));
    expect(error.code).toBe('BUNDLE_INVALID');
    expect(error.detail.file).toBe(name);
    expect(error.message).toContain(name);
  });
  it('rejects links, hidden files and case-only duplicates', async () => {
    expect((await rejection(await zip([{ path: 'index.html', data: html }, { path: 'link.js', mode: 0o120777 }]))).detail.file).toBe('link.js');
    expect((await rejection(await zip([{ path: 'index.html', data: html }, { path: '.env.js' }]))).detail.file).toBe('.env.js');
    expect((await rejection(await zip([{ path: 'index.html', data: html }, { path: 'INDEX.html', data: html }]))).message).toContain('대소문자');
  });
  it('rejects text files that contain credential-like values', async () => {
    const error = await rejection(await zip([{ path: 'index.html', data: html }, { path: 'app.JS', data: Buffer.from('const k="ghp_' + 'x'.repeat(30) + '"') }]));
    expect(error.detail.file).toBe('app.JS');
  });
  it('extracts files below the output directory', async () => {
    const output = path.join(folder, 'out-' + ++count);
    await readGameBundle(await zip([{ path: 'index.html', data: html }, { path: 'assets/a.pck', data: Buffer.from('pck') }]), { limits, outputDirectory: output });
    expect((await readdir(output)).sort()).toEqual(['assets', 'index.html']);
    expect(await readFile(path.join(output, 'assets', 'a.pck'), 'utf8')).toBe('pck');
  });
});
describe('game bundle limits (DEC-0263)', () => {
  it('names the file count limit', async () => {
    const entries: Entry[] = [{ path: 'index.html', data: html }, ...Array.from({ length: limits.files }, (_, n) => ({ path: `f${n}.js` }))];
    const error = await rejection(await zip(entries));
    expect(error.code).toBe('BUNDLE_LIMIT_EXCEEDED');
    expect(error.detail.limit).toBe('files');
  });
  it('names the single file limit and the file', async () => {
    const error = await rejection(await zip([{ path: 'index.html', data: html }, { path: 'big.data', data: Buffer.alloc(limits.fileBytes + 1) }]));
    expect(error.detail).toEqual({ limit: 'fileBytes', file: 'big.data' });
  });
  it('stops a highly compressed bundle at the unzipped total limit before decompressing', async () => {
    const entries: Entry[] = [{ path: 'index.html', data: html }, ...Array.from({ length: 3 }, (_, n) => ({ path: `part${n}.data`, data: Buffer.alloc(limits.fileBytes - 1) }))];
    const file = await zip(entries);
    expect((await readFile(file)).length).toBeLessThan(limits.zipBytes);
    expect((await rejection(file)).detail.limit).toBe('expandedBytes');
  });
  it('names the path length limit and the file', async () => {
    const name = 'a/'.repeat(30) + 'long.js';
    const error = await rejection(await zip([{ path: 'index.html', data: html }, { path: name }]));
    expect(error.detail).toEqual({ limit: 'pathLength', file: name });
  });
  it('rejects a ZIP file over the upload size limit', async () => {
    const error = await rejection(await zip([{ path: 'index.html', data: html }]), { ...limits, zipBytes: 30 });
    expect(error.detail).toEqual({ limit: 'zipBytes' });
  });
});

describe('macOS Finder ZIP metadata (DEC-0275)', () => {
  it('skips __MACOSX/ and .DS_Store instead of rejecting, and does not extract them', async () => {
    const output = path.join(folder, `mac-${++count}`);
    const file = await zip([
      { path: 'index.html', data: html },
      { path: 'js/game.js', data: Buffer.from('1') },
      { path: '.DS_Store', data: Buffer.from('ds') },
      { path: 'js/.DS_Store', data: Buffer.from('ds') },
      { path: '__MACOSX/' },
      { path: '__MACOSX/._index.html', data: Buffer.from('fork') },
      { path: '__MACOSX/js/._game.js', data: Buffer.from('fork') },
    ]);
    const result = await readGameBundle(file, { limits, outputDirectory: output });
    expect(result.files.map(entry => entry.path).sort()).toEqual(['index.html', 'js/game.js']);
    expect((await readdir(output)).sort()).toEqual(['index.html', 'js']);
    expect(await readdir(path.join(output, 'js'))).toEqual(['game.js']);
  });
  it('does not count skipped metadata toward the file limit', async () => {
    const extra = Array.from({ length: limits.files + 2 }, (_, i) => ({ path: `__MACOSX/._f${i}`, data: Buffer.from('m') }));
    await expect(readGameBundle(await zip([{ path: 'index.html', data: html }, ...extra]), { limits })).resolves.toBeTruthy();
  });
  it('still rejects other hidden files and a folder merely named like the metadata', async () => {
    expect((await rejection(await zip([{ path: 'index.html', data: html }, { path: '.env.js' }]))).code).toBe('BUNDLE_INVALID');
    expect((await rejection(await zip([{ path: 'index.html', data: html }, { path: 'js/.secret.js' }]))).code).toBe('BUNDLE_INVALID');
    expect((await rejection(await zip([{ path: 'index.html', data: html }, { path: 'a/__MACOSX/.x.js' }]))).code).toBe('BUNDLE_INVALID');
  });
});
