import { resolve } from "node:path";
import { GAME_BUNDLE_LIMITS, type GameBundleLimits } from "@zm/platform-contracts";
export interface Config {
  databaseUrl: string;
  files: string;
  port: number;
  assetPort: number;
  webOrigin: string;
  assetOrigin: string;
  testAuth: boolean;
  sessionSeconds: number;
  codeSeconds: number;
  statusSeconds: number;
  assetSecret: string;
  /** Per-version game bundle limits. */
  gameLimits: GameBundleLimits;
}
/** Environment variable for each game bundle limit (DEC-0263: operational values, not code). */
export const GAME_LIMIT_ENV: Record<keyof GameBundleLimits, string> = {
  zipBytes: "ZM_GAME_MAX_ZIP_BYTES",
  expandedBytes: "ZM_GAME_MAX_EXPANDED_BYTES",
  fileBytes: "ZM_GAME_MAX_FILE_BYTES",
  files: "ZM_GAME_MAX_FILES",
  pathLength: "ZM_GAME_MAX_PATH_LENGTH",
};
export function gameLimitsFromEnv(
  env: NodeJS.ProcessEnv = process.env,
): GameBundleLimits {
  const limits = { ...GAME_BUNDLE_LIMITS };
  for (const key of Object.keys(GAME_LIMIT_ENV) as Array<keyof GameBundleLimits>) {
    const raw = env[GAME_LIMIT_ENV[key]];
    if (raw === undefined || raw === "") continue;
    const value = Number(raw);
    if (!Number.isSafeInteger(value) || value <= 0)
      throw new Error(`${GAME_LIMIT_ENV[key]}는 양의 정수여야 합니다.`);
    limits[key] = value;
  }
  return limits;
}
export function config(): Config {
  // No production deployment defaults: this entry point is explicitly a local trial.
  if (process.env.ZM_MODE !== "local-test")
    throw new Error(
      "ZM_MODE=local-test가 필요합니다. 운영 배포 진입점이 아닙니다.",
    );
  if (
    !process.env.DATABASE_URL ||
    !process.env.ZM_ASSET_SECRET ||
    process.env.ZM_ASSET_SECRET.length < 32
  )
    throw new Error("DATABASE_URL 및 32자 이상 ZM_ASSET_SECRET이 필요합니다.");
  return {
    databaseUrl: process.env.DATABASE_URL,
    files: resolve(process.env.ZM_FILES ?? ".trial-files"),
    port: Number(process.env.PORT ?? 4310),
    assetPort: Number(process.env.ASSET_PORT ?? 4311),
    webOrigin: process.env.WEB_ORIGIN ?? "http://localhost:4300",
    assetOrigin: process.env.ASSET_ORIGIN ?? "http://localhost:4311",
    testAuth: process.env.ZM_TEST_AUTH === "1",
    sessionSeconds: 3600,
    codeSeconds: 60,
    statusSeconds: 86400,
    assetSecret: process.env.ZM_ASSET_SECRET,
    gameLimits: gameLimitsFromEnv(),
  };
}
