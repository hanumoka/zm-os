import { createWriteStream } from 'node:fs';
import { mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { Transform, Writable, type Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import yauzl from 'yauzl';
import { GAME_ENTRY, type GameBundleLimits } from '@zm/platform-contracts';
import { SECRET_PATTERN, SECRET_SCANNED_EXTENSIONS, validatePath } from './bundle';

export type GameBundleLimitName = keyof GameBundleLimits;
export interface GameBundleErrorDetail { limit?: GameBundleLimitName; file?: string }
/** A rejected game bundle. `detail` names the exceeded limit and the offending file when known. */
export class GameBundleError extends Error {
  constructor(
    readonly code: 'BUNDLE_INVALID' | 'BUNDLE_LIMIT_EXCEEDED',
    message: string,
    readonly detail: GameBundleErrorDetail = {},
  ) {
    super(message);
    this.name = 'GameBundleError';
  }
}
export interface GameBundleFile { path: string; size: number }
export interface GameBundleResult { files: GameBundleFile[]; totalBytes: number }
export interface GameBundleOptions {
  limits: GameBundleLimits;
  /** When set, files are written below this existing or creatable directory. */
  outputDirectory?: string;
  timeoutMs?: number;
}

const limitLabels: Record<GameBundleLimitName, string> = {
  zipBytes: '올리는 ZIP 크기',
  expandedBytes: '압축을 푼 전체 크기',
  fileBytes: '파일 하나의 크기',
  files: '파일 수',
  pathLength: '경로 길이',
};
function shown(name: string): string {
  return [...name].map(char => (char.charCodeAt(0) < 32 || char.charCodeAt(0) === 127 ? '?' : char)).join('').slice(0, 300);
}
export function limitError(limit: GameBundleLimitName, limits: GameBundleLimits, file?: string): GameBundleError {
  const unit = limit === 'files' ? '개' : limit === 'pathLength' ? '자' : ' bytes';
  const where = file ? ` (파일: ${shown(file)})` : '';
  return new GameBundleError('BUNDLE_LIMIT_EXCEEDED', `${limitLabels[limit]} 한도 ${limits[limit]}${unit}를 넘었습니다${where}.`, file === undefined ? { limit } : { limit, file });
}
function invalid(message: string, file?: string): GameBundleError {
  return new GameBundleError('BUNDLE_INVALID', file === undefined ? message : `${message} (파일: ${shown(file)})`, file === undefined ? {} : { file });
}

function open(file: string): Promise<yauzl.ZipFile> {
  return new Promise((resolve, reject) => {
    yauzl.open(file, { lazyEntries: true, strictFileNames: true, validateEntrySizes: true, autoClose: false }, (error, zip) => {
      if (error || !zip) reject(invalid('ZIP 파일을 읽지 못했습니다.'));
      else resolve(zip);
    });
  });
}
/** Visits entries one at a time; the next entry is read only after `visit` settles. */
function walk(zip: yauzl.ZipFile, signal: AbortSignal, visit: (entry: yauzl.Entry) => Promise<void>): Promise<void> {
  return new Promise((resolve, reject) => {
    const fail = (error: unknown): void => { signal.removeEventListener('abort', onAbort); reject(error); };
    const onAbort = (): void => fail(invalid('ZIP 검사 시간 한도를 넘었습니다.'));
    if (signal.aborted) { onAbort(); return; }
    signal.addEventListener('abort', onAbort, { once: true });
    zip.on('error', () => fail(invalid('ZIP 파일 구조가 올바르지 않습니다.')));
    zip.on('end', () => { signal.removeEventListener('abort', onAbort); resolve(); });
    zip.on('entry', (entry: yauzl.Entry) => {
      if (signal.aborted) return;
      visit(entry).then(() => { if (!signal.aborted) zip.readEntry(); }, fail);
    });
    zip.readEntry();
  });
}
function openStream(zip: yauzl.ZipFile, entry: yauzl.Entry): Promise<Readable> {
  return new Promise((resolve, reject) => {
    zip.openReadStream(entry, (error, stream) => {
      if (error || !stream) reject(invalid('ZIP 안의 파일을 읽지 못했습니다.', entry.fileName));
      else resolve(stream);
    });
  });
}
function isDirectory(entry: yauzl.Entry): boolean { return entry.fileName.endsWith('/'); }
/**
 * macOS Finder adds `__MACOSX/` (resource forks) and `.DS_Store` to every ZIP it makes.
 * They are never part of a game, so both passes skip them instead of rejecting the bundle
 * (zm-docs DEC-0275). Skipped entries are not decompressed, counted or extracted.
 * Every other hidden file is still rejected by `validatePath`.
 */
export function isMacZipMetadata(name: string): boolean {
  return name === '__MACOSX/' || name.startsWith('__MACOSX/') || name === '.DS_Store' || name.endsWith('/.DS_Store');
}

/**
 * Pass 1: the central directory only. Paths, types, duplicates, counts and declared sizes are
 * checked before any byte is decompressed.
 */
async function checkDirectory(zip: yauzl.ZipFile, limits: GameBundleLimits, signal: AbortSignal): Promise<void> {
  const names = new Set<string>();
  let files = 0, directories = 0, declared = 0;
  await walk(zip, signal, async entry => {
    const name = entry.fileName;
    if (isMacZipMetadata(name)) return;
    if (name.length > limits.pathLength) throw limitError('pathLength', limits, name);
    if (isDirectory(entry)) {
      if (++directories > limits.files) throw limitError('files', limits);
      try { validatePath(name.slice(0, -1), { maxLength: limits.pathLength, directory: true }); }
      catch (error) { throw invalid(error instanceof Error ? error.message : '안전하지 않은 경로입니다.', name); }
      return;
    }
    if (++files > limits.files) throw limitError('files', limits);
    try { validatePath(name, { maxLength: limits.pathLength }); }
    catch (error) { throw invalid(error instanceof Error ? error.message : '안전하지 않은 경로입니다.', name); }
    const key = name.toLowerCase();
    if (names.has(key)) throw invalid('대소문자만 다른 같은 경로가 있습니다.', name);
    names.add(key);
    const mode = (entry.externalFileAttributes >>> 16) & 0xf000;
    if (mode && mode !== 0x8000) throw invalid('일반 파일이 아닌 ZIP 항목(링크 등)은 받지 않습니다.', name);
    if (entry.isEncrypted()) throw invalid('암호화된 ZIP 항목은 받지 않습니다.', name);
    if (entry.uncompressedSize > limits.fileBytes) throw limitError('fileBytes', limits, name);
    declared += entry.uncompressedSize;
    if (declared > limits.expandedBytes) throw limitError('expandedBytes', limits, name);
  });
  if (!names.has(GAME_ENTRY)) {
    const nested = [...names].find(name => /^[^/]+\/index\.html$/.test(name));
    if (nested) throw invalid(`ZIP 맨 위에 ${GAME_ENTRY}이 없습니다. 폴더째 압축한 것 같습니다. "${shown(nested.split('/')[0] ?? '')}" 폴더 안의 파일을 골라 압축하세요.`);
    throw invalid(`ZIP 맨 위에 ${GAME_ENTRY}이 필요합니다.`);
  }
}

/** Pass 2: decompress every file, counting real bytes so a lying header cannot exceed a limit. */
async function readContents(zip: yauzl.ZipFile, options: GameBundleOptions, signal: AbortSignal): Promise<GameBundleResult> {
  const { limits, outputDirectory } = options;
  const root = outputDirectory ? path.resolve(outputDirectory) : undefined;
  const result: GameBundleFile[] = [];
  let total = 0;
  await walk(zip, signal, async entry => {
    if (isDirectory(entry) || isMacZipMetadata(entry.fileName)) return;
    const name = entry.fileName;
    const scan = SECRET_SCANNED_EXTENSIONS.has(path.posix.extname(name).toLowerCase());
    let bytes = 0, tail = '';
    const counter = new Transform({
      transform(chunk: Buffer, _encoding, callback): void {
        bytes += chunk.length; total += chunk.length;
        if (bytes > limits.fileBytes) { callback(limitError('fileBytes', limits, name)); return; }
        if (total > limits.expandedBytes) { callback(limitError('expandedBytes', limits, name)); return; }
        if (bytes > entry.uncompressedSize) { callback(invalid('압축을 푼 크기가 ZIP 기록과 다릅니다.', name)); return; }
        if (scan) {
          // latin1 keeps a 1:1 byte mapping, so a pattern split across chunks is still found.
          const text = tail + chunk.toString('latin1');
          if (SECRET_PATTERN.test(text)) { callback(invalid('비밀정보로 의심되는 값이 있습니다.', name)); return; }
          tail = text.slice(-256);
        }
        callback(null, chunk);
      },
    });
    let sink: Writable;
    if (root) {
      const target = path.resolve(root, name);
      if (!target.startsWith(root + path.sep)) throw invalid('안전하지 않은 번들 경로입니다.', name);
      await mkdir(path.dirname(target), { recursive: true });
      sink = createWriteStream(target, { flags: 'wx' });
    } else sink = new Writable({ write(_chunk: Buffer, _encoding, callback): void { callback(); } });
    const source = await openStream(zip, entry);
    try { await pipeline(source, counter, sink, { signal }); }
    catch (error) {
      if (error instanceof GameBundleError) throw error;
      if (signal.aborted) throw invalid('ZIP 검사 시간 한도를 넘었습니다.');
      throw invalid('ZIP 안의 파일을 읽지 못했습니다.', name);
    }
    if (bytes !== entry.uncompressedSize) throw invalid('파일 크기가 ZIP 기록과 다릅니다.', name);
    result.push({ path: name, size: bytes });
  });
  return { files: result, totalBytes: total };
}

/**
 * Checks a game bundle ZIP on disk (DEC-0263, DEC-0264) and optionally extracts it.
 * Only a root `index.html` is required; `manifest.json`, if present, is an ordinary file.
 */
export async function readGameBundle(file: string, options: GameBundleOptions): Promise<GameBundleResult> {
  const size = (await stat(file)).size;
  if (size > options.limits.zipBytes) throw limitError('zipBytes', options.limits);
  if (size < 22) throw invalid('ZIP 파일이 아닙니다.');
  const signal = AbortSignal.timeout(options.timeoutMs ?? 300_000);
  const first = await open(file);
  try { await checkDirectory(first, options.limits, signal); }
  finally { first.close(); }
  const second = await open(file);
  try { return await readContents(second, options, signal); }
  finally { second.close(); }
}
