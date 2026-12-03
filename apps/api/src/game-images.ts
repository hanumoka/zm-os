import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Request, Response } from "express";
import type { PoolClient } from "pg";
import {
  GAME_IMAGE_LIMITS,
  SCREENSHOT_LIMIT_DEFAULT,
  type GameImageKind,
  type GameImageType,
  type GameImageView,
  type ScreenshotLimitSettingView,
} from "@zm/platform-contracts";
import { one } from "./db.js";
import { ApiError } from "./common.js";

/**
 * Game page images (zm-docs DEC-0268). Files live under `files/game-images/<appId>/<imageId>`,
 * outside the game bundle folders and never on the asset origin. They are read back only through
 * API routes that check the game first: the public route serves an image only while the game is
 * public (DEC-0234 2, DEC-0254 2), the owner route only to the owner of a game that is not deleted.
 * Deleting a game removes the whole folder through the game file cleanup (DEC-0258 5).
 */
export interface DetectedImage {
  type: GameImageType;
  width: number;
  height: number;
}
export interface GameImageRow {
  id: string;
  app_id: string;
  kind: GameImageKind;
  type: GameImageType;
  bytes: number;
  width: number;
  height: number;
}
/** Folder of one game's page images, relative to `cfg.files`. */
export function gameImageFolder(appId: string): string {
  return `game-images/${appId}`;
}
export function gameImagePath(files: string, appId: string, imageId: string): string {
  return join(files, gameImageFolder(appId), imageId);
}
export function publicImageUrl(appId: string, imageId: string): string {
  return `/v1/games/${appId}/images/${imageId}`;
}
export function ownerImageUrl(appId: string, imageId: string): string {
  return `/v1/developer/apps/${appId}/images/${imageId}`;
}
export function imageView(row: GameImageRow): GameImageView {
  return {
    id: row.id,
    kind: row.kind,
    type: row.type,
    bytes: row.bytes,
    width: row.width,
    height: row.height,
    url: ownerImageUrl(row.app_id, row.id),
  };
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
function ascii(data: Buffer, offset: number, length: number): string {
  return data.subarray(offset, offset + length).toString("latin1");
}
function png(data: Buffer): DetectedImage | null {
  if (data.length < 33 || !PNG_SIGNATURE.every((byte, i) => data[i] === byte)) return null;
  // The first chunk must be a 13-byte IHDR (PNG spec 11.2.2).
  if (data.readUInt32BE(8) !== 13 || ascii(data, 12, 4) !== "IHDR") return null;
  return { type: "image/png", width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
}
/** Start-of-frame markers that carry the picture size (all SOFn but DHT C4, JPG C8, DAC CC). */
function isFrameMarker(marker: number): boolean {
  return marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
}
function jpeg(data: Buffer): DetectedImage | null {
  if (data.length < 4 || data[0] !== 0xff || data[1] !== 0xd8 || data[2] !== 0xff) return null;
  let at = 2;
  while (at + 4 <= data.length) {
    if (data[at] !== 0xff) return null;
    const marker = data[at + 1]!;
    if (marker === 0xff) {
      at += 1; // fill byte
      continue;
    }
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      at += 2; // markers without a length
      continue;
    }
    // Scan data or the end before any frame header: not a usable picture.
    if (marker === 0xda || marker === 0xd9) return null;
    const length = data.readUInt16BE(at + 2);
    if (length < 2) return null;
    if (isFrameMarker(marker)) {
      if (at + 9 > data.length) return null;
      return { type: "image/jpeg", height: data.readUInt16BE(at + 5), width: data.readUInt16BE(at + 7) };
    }
    at += 2 + length;
  }
  return null;
}
function webp(data: Buffer): DetectedImage | null {
  if (data.length < 30 || ascii(data, 0, 4) !== "RIFF" || ascii(data, 8, 4) !== "WEBP") return null;
  // The RIFF size must fit in what was sent: a truncated file is refused.
  if (data.readUInt32LE(4) + 8 > data.length) return null;
  const chunk = ascii(data, 12, 4);
  if (chunk === "VP8 ") {
    if (data[23] !== 0x9d || data[24] !== 0x01 || data[25] !== 0x2a) return null;
    return { type: "image/webp", width: data.readUInt16LE(26) & 0x3fff, height: data.readUInt16LE(28) & 0x3fff };
  }
  if (chunk === "VP8L") {
    if (data[20] !== 0x2f) return null;
    const b1 = data[21]!, b2 = data[22]!, b3 = data[23]!, b4 = data[24]!;
    return {
      type: "image/webp",
      width: 1 + (((b2 & 0x3f) << 8) | b1),
      height: 1 + (((b4 & 0x0f) << 10) | (b3 << 2) | ((b2 & 0xc0) >> 6)),
    };
  }
  if (chunk === "VP8X")
    return { type: "image/webp", width: 1 + data.readUIntLE(24, 3), height: 1 + data.readUIntLE(27, 3) };
  return null;
}
/**
 * Identifies a PNG, JPEG or WebP picture from its content and reads its size. Anything else (SVG,
 * GIF, HTML, a renamed file, a truncated header) is null. Exported for the API tests.
 */
export function detectImage(data: Buffer): DetectedImage | null {
  return png(data) ?? jpeg(data) ?? webp(data);
}
/** Checks an uploaded image against the format and size rules; throws the public error. */
export function checkImage(data: Buffer): DetectedImage {
  const image = detectImage(data);
  if (!image)
    throw new ApiError(
      415,
      "IMAGE_TYPE_UNSUPPORTED",
      "PNG, JPEG, WebP 그림 파일만 올릴 수 있습니다. 파일 내용이 이 형식이 아닙니다.",
    );
  if (
    image.width < 1 ||
    image.height < 1 ||
    image.width > GAME_IMAGE_LIMITS.side ||
    image.height > GAME_IMAGE_LIMITS.side
  )
    throw new ApiError(
      400,
      "IMAGE_DIMENSIONS_INVALID",
      `그림의 가로·세로는 각각 ${GAME_IMAGE_LIMITS.side}픽셀 이하여야 합니다.`,
      { limit: String(GAME_IMAGE_LIMITS.side) },
    );
  return image;
}
function tooLarge(): ApiError {
  return new ApiError(
    413,
    "IMAGE_TOO_LARGE",
    `그림 파일 하나는 ${GAME_IMAGE_LIMITS.bytes / (1024 * 1024)} MB 이하여야 합니다.`,
    { limit: String(GAME_IMAGE_LIMITS.bytes) },
  );
}
/** Reads an image request body into memory, stopping as soon as it passes the size cap. */
export function readImageBody(req: Request): Promise<Buffer> {
  const declared = Number(req.headers["content-length"]);
  if (Number.isFinite(declared) && declared > GAME_IMAGE_LIMITS.bytes)
    return Promise.reject(tooLarge());
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let bytes = 0;
    let done = false;
    const fail = (error: ApiError): void => {
      if (done) return;
      done = true;
      req.pause();
      reject(error);
    };
    req.on("data", (chunk: Buffer) => {
      if (done) return;
      bytes += chunk.length;
      if (bytes > GAME_IMAGE_LIMITS.bytes) return fail(tooLarge());
      chunks.push(chunk);
    });
    req.on("end", () => {
      if (done) return;
      done = true;
      resolve(Buffer.concat(chunks));
    });
    req.on("close", () => {
      if (!req.complete) fail(new ApiError(400, "UPLOAD_ABORTED", "업로드가 중간에 끊겼습니다."));
    });
    req.on("error", () => fail(new ApiError(400, "UPLOAD_ABORTED", "업로드가 중간에 끊겼습니다.")));
  });
}
/** DEC-0268 1-3 operator setting. A missing or malformed row means the first value, 5. */
export async function screenshotLimit(db: PoolClient): Promise<ScreenshotLimitSettingView> {
  const row = await one<{ value: unknown; updated_at: Date }>(
    db,
    "SELECT value,updated_at FROM platform_settings WHERE key='game_screenshot_limit'",
  );
  const value = row?.value;
  return {
    limit: typeof value === "number" && Number.isSafeInteger(value) && value > 0 ? value : SCREENSHOT_LIMIT_DEFAULT,
    updatedAt: row ? row.updated_at.toISOString() : null,
  };
}
export async function gameImages(db: PoolClient, appId: string): Promise<GameImageRow[]> {
  return (
    await db.query<GameImageRow>(
      "SELECT id,app_id,kind,type,bytes,width,height FROM game_images WHERE app_id=$1 ORDER BY kind,created_at,id",
      [appId],
    )
  ).rows;
}
/**
 * Sends one stored image. The caller has already checked who may see it. The response is the bare
 * picture: its own type from the content check, no scripts, not readable by other sites, not cached
 * (the API sets no-store and nosniff on every response).
 */
export async function sendImage(
  db: PoolClient,
  res: Response,
  files: string,
  appId: string,
  imageId: string,
  missing: () => ApiError,
): Promise<void> {
  const row = await one<GameImageRow>(
    db,
    "SELECT id,app_id,kind,type,bytes,width,height FROM game_images WHERE id=$1 AND app_id=$2",
    [imageId, appId],
  );
  if (!row) throw missing();
  let data: Buffer;
  try {
    data = await readFile(gameImagePath(files, appId, imageId));
  } catch {
    throw missing();
  }
  res
    .status(200)
    .set({
      "Content-Security-Policy": "default-src 'none'; sandbox",
      "Cross-Origin-Resource-Policy": "same-origin",
    })
    .type(row.type)
    .send(data);
}
