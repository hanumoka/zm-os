import { randomUUID } from "node:crypto";
import { readdir, rm, stat } from "node:fs/promises";
import { join } from "node:path";
import type { PoolClient } from "pg";
import { Database, one, audit } from "./db.js";
import type { Config } from "./config.js";
import { gameImageFolder } from "./game-images.js";

/** How long one cleanup attempt may hold its job before another worker may take it over. */
const LEASE_SECONDS = 120;
/** Wait before trying a failed cleanup again; grows with attempts up to RETRY_MAX_SECONDS. */
const RETRY_BASE_SECONDS = 30;
const RETRY_MAX_SECONDS = 3600;

/** Files of one version, relative to `cfg.files`. `*` is the bundle revision number. */
export function versionFileTargets(versionId: string): string[] {
  return [`uploads/${versionId}.zip`, `prepared/${versionId}-*`];
}

/**
 * Queues the bundle file cleanup of every version of a deleted game (DEC-0258 5-6) and stops its
 * bundle checks, all in the caller's deletion transaction. Only this game's files are targets: its
 * bundle files and, if it ever had any, its game page images (DEC-0268) in one more job.
 */
export async function queueDeletedGameFiles(
  db: PoolClient,
  appId: string,
): Promise<number> {
  const versions = (
    await db.query<{ id: string }>("SELECT id FROM versions WHERE app_id=$1", [appId])
  ).rows;
  // A check still running finishes into a folder the cleanup removes; queued checks never start.
  await db.query(
    "UPDATE bundle_jobs SET status='cancelled',error='게임 삭제' WHERE version_id IN(SELECT id FROM versions WHERE app_id=$1) AND status IN('queued','retry_wait','running')",
    [appId],
  );
  for (const version of versions)
    await db.query(
      "INSERT INTO game_file_cleanups(id,app_id,version_id,targets) VALUES($1,$2,$3,$4) ON CONFLICT(version_id) DO NOTHING",
      [randomUUID(), appId, version.id, JSON.stringify(versionFileTargets(version.id))],
    );
  // Owners add and remove images in a transaction that also writes or removes the file, so a game
  // without image rows has no image files.
  if (await one(db, "SELECT 1 FROM game_images WHERE app_id=$1 LIMIT 1", [appId]))
    await db.query(
      "INSERT INTO game_file_cleanups(id,app_id,kind,targets) VALUES($1,$2,'images',$3) ON CONFLICT DO NOTHING",
      [randomUUID(), appId, JSON.stringify([`${gameImageFolder(appId)}/`])],
    );
  return versions.length;
}

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return false;
    throw error;
  }
}

async function preparedFolders(files: string, versionId: string): Promise<string[]> {
  try {
    return (await readdir(join(files, "prepared"))).filter((name) =>
      name.startsWith(`${versionId}-`),
    );
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw error;
  }
}

/**
 * Removes the files of one version and checks that they are gone. Returns the relative paths that
 * were present and removed. Throws if anything is still there after removal.
 */
async function removeVersionFiles(files: string, versionId: string): Promise<string[]> {
  const removed: string[] = [];
  const zip = `uploads/${versionId}.zip`;
  if (await exists(join(files, zip))) {
    await rm(join(files, zip), { force: true });
    removed.push(zip);
  }
  for (const folder of await preparedFolders(files, versionId)) {
    await rm(join(files, "prepared", folder), { recursive: true, force: true });
    removed.push(`prepared/${folder}`);
  }
  // Completion only after the storage confirms the removal (DEC-0258 5).
  if (await exists(join(files, zip)))
    throw new Error("올린 ZIP이 아직 남아 있습니다.");
  if ((await preparedFolders(files, versionId)).length)
    throw new Error("준비된 번들 폴더가 아직 남아 있습니다.");
  return removed;
}

/** Removes a deleted game's page image folder and checks that it is gone. */
async function removeImageFiles(files: string, appId: string): Promise<string[]> {
  const folder = gameImageFolder(appId);
  if (!(await exists(join(files, folder)))) return [];
  await rm(join(files, folder), { recursive: true, force: true });
  if (await exists(join(files, folder))) throw new Error("게임 소개 그림 폴더가 아직 남아 있습니다.");
  return [`${folder}/`];
}

/**
 * One step of the deleted game file cleanup. Returns false when no cleanup is due.
 * A cleanup waits while a bundle check of the same version still holds a live lease.
 */
export async function cleanDeletedGameFiles(db: Database, cfg: Config): Promise<boolean> {
  const job = await db.transaction(async (tx) => {
    const row = await one<{ id: string; app_id: string; version_id: string | null; kind: string; attempts: number }>(
      tx,
      `SELECT c.id,c.app_id,c.version_id,c.kind,c.attempts FROM game_file_cleanups c
       WHERE ((c.status IN('queued','retry_wait') AND c.next_attempt_at<=now()) OR (c.status='running' AND c.lease_until<now()))
       AND NOT EXISTS(SELECT 1 FROM bundle_jobs j WHERE j.version_id=c.version_id AND j.lease_until>now())
       ORDER BY c.next_attempt_at,c.id FOR UPDATE OF c SKIP LOCKED LIMIT 1`,
    );
    if (!row) return undefined;
    await tx.query(
      "UPDATE game_file_cleanups SET status='running',attempts=attempts+1,lease_until=now()+$2*interval '1 second' WHERE id=$1",
      [row.id, LEASE_SECONDS],
    );
    return { ...row, attempts: row.attempts + 1 };
  });
  if (!job) return false;
  try {
    const removed = job.version_id
      ? await removeVersionFiles(cfg.files, job.version_id)
      : await removeImageFiles(cfg.files, job.app_id);
    await db.transaction(async (tx) => {
      await tx.query(
        "UPDATE game_file_cleanups SET status='completed',removed=$2,error='',lease_until=NULL,completed_at=now() WHERE id=$1",
        [job.id, JSON.stringify(removed)],
      );
      await audit(tx, null, "game.files_cleaned", job.version_id ?? job.app_id, {
        appId: job.app_id,
        kind: job.kind,
        removed,
        attempts: job.attempts,
      });
    });
  } catch (error) {
    // The game stays deleted and blocked; only the file removal is tried again later.
    const message = error instanceof Error ? error.message : "파일 정리 실패";
    const wait = Math.min(RETRY_BASE_SECONDS * 2 ** (job.attempts - 1), RETRY_MAX_SECONDS);
    await db.transaction(async (tx) => {
      await tx.query(
        "UPDATE game_file_cleanups SET status='retry_wait',error=$2,lease_until=NULL,next_attempt_at=now()+$3*interval '1 second' WHERE id=$1",
        [job.id, message.slice(0, 400), wait],
      );
      await audit(tx, null, "game.files_cleanup_failed", job.version_id ?? job.app_id, {
        appId: job.app_id,
        kind: job.kind,
        attempts: job.attempts,
      });
    });
  }
  return true;
}
