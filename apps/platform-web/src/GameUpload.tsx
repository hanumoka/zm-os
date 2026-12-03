import { useEffect, useState } from "react";
import {
  CREATOR_NAME_MAX,
  GAME_BUNDLE_LIMITS,
  checkCreatorName,
  NO_PAYMENTS_OR_ADS_TEXTS,
  NO_PAYMENTS_OR_ADS_TEXT_VERSION,
  RIGHTS_TEXTS,
  RIGHTS_TEXT_VERSION,
  permissions,
  type GameReviewSettingView,
  type GameUploadTicket,
  type UserView,
} from "@zm/platform-contracts";
import { api, errorMessage } from "./api";
import { Empty, Field } from "./components";
import { Link, currentPath, navigate, paths } from "./router";
import type { AppVersion, ManagedApp, RunAction } from "./types";
const permissionLabels: Record<(typeof permissions)[number], string> = {
  "local-storage": "이 기기에 게임 데이터 저장",
  "cloud-storage": "zm-os 서버에 개인 데이터 저장",
  "app-identity": "이 게임 전용 사용자 식별자",
  "external-api": "외부 서버 이용 (아래에 주소 입력)",
};
/** Large game ZIPs can take a while; the default request timeout is for small JSON calls. */
const UPLOAD_TIMEOUT_MS = 60 * 60 * 1000;
const MB = 1024 * 1024;
function size(bytes: number): string {
  return bytes >= MB ? `${Math.round(bytes / MB)} MB` : `${Math.ceil(bytes / 1024)} KB`;
}
/**
 * Game register and new version (zm-docs S13; DEC-0264 fields, DEC-0265 rights check, DEC-0252
 * no paid sale/ads check while review is off). Uses the two-request upload: metadata as JSON for a
 * ticket, then the ZIP to that ticket. Uploading does not publish.
 */
export function GameUpload({
  gameId,
  user,
  busy,
  run,
}: {
  /** Absent for a new game. */
  gameId?: string;
  user: UserView | null;
  busy: boolean;
  run: RunAction;
}): React.JSX.Element {
  const [game, setGame] = useState<ManagedApp | null>(null);
  /** Set once a new game is created, so a failed ZIP upload retries on the same game. */
  const [createdId, setCreatedId] = useState("");
  const [reviewOn, setReviewOn] = useState<boolean | null>(null);
  const [file, setFile] = useState<File | null>(null);
  /** A new version starts from the latest description, so the game page keeps its text unless changed. */
  const [lastDescription, setLastDescription] = useState("");
  const [loadError, setLoadError] = useState("");
  const userId = user?.id;
  const active = user?.status === "active" && !user.requiresReauth;
  useEffect(() => {
    if (!userId || !active) return;
    let current = true;
    void Promise.all([
      api<GameReviewSettingView>("/developer/game-version-review"),
      gameId ? api<ManagedApp[]>("/developer/apps") : Promise.resolve([]),
      gameId ? api<AppVersion[]>(`/developer/apps/${gameId}/versions`).catch(() => []) : Promise.resolve([]),
    ]).then(([review, apps, versions]) => {
      if (!current) return;
      setReviewOn(review.enabled);
      if (gameId) {
        const found = apps.find(item => item.id === gameId) ?? null;
        setLastDescription(versions[0]?.manifest?.description ?? "");
        setGame(found);
        if (!found) setLoadError("내 게임에서 이 게임을 찾지 못했습니다.");
      }
    }).catch(e => { if (current) setLoadError(errorMessage(e)); });
    return (): void => { current = false; };
  }, [userId, active, gameId]);
  if (!user)
    return <Empty><Link to={paths.login(currentPath())} className="button primary">로그인하고 게임 올리기</Link></Empty>;
  if (!active) return <p className="error-text">지금 계정 상태로는 게임을 올릴 수 없습니다. 내 계정에서 확인해 주세요.</p>;
  if (loadError) return <><p role="alert" className="error-text">{loadError}</p><Link to={paths.myGames()}>내 게임으로</Link></>;
  if (reviewOn === null || (gameId && !game)) return <p role="status">올리기 화면을 준비하고 있습니다…</p>;
  const limits = GAME_BUNDLE_LIMITS;
  // DEC-0280 1: a member's first game asks for the public creator name once.
  const askCreatorName = !game && !createdId && !user.creatorName;
  return (
    <section className="game-upload" aria-labelledby="upload-title">
      <div className="community-title">
        <h1 id="upload-title">{game ? `${game.name} · 새 버전 올리기` : "새 게임 올리기"}</h1>
        <p>올려도 바로 공개되지 않습니다. 내 게임에서 먼저 플레이해 보고 「이 버전 공개」를 누르세요. 버전 번호는 서버가 1, 2, 3… 순서로 붙입니다.</p>
      </div>
      <form className="upload-form" onSubmit={e => {
        e.preventDefault();
        if (!file) return;
        const values = new FormData(e.currentTarget);
        const text = (name: string): string => String(values.get(name) ?? "").trim();
        const name = game ? game.name : text("name");
        void run(async () => {
          let id = game?.id ?? createdId;
          if (!id) {
            let creatorName: string | undefined;
            if (askCreatorName) {
              const checked = checkCreatorName(values.get("creatorName"));
              if (!checked.ok) throw new Error(checked.message);
              creatorName = checked.name;
            }
            id = (await api<ManagedApp>("/developer/apps", "POST", { name, creatorName })).id;
            setCreatedId(id);
          }
          const ticket = await api<GameUploadTicket>(`/developer/apps/${id}/version-uploads`, "POST", {
            name,
            description: text("description"),
            permissions: values.getAll("permissions").map(String),
            apiOrigins: text("apiOrigins").split(/\s+/).filter(Boolean),
            privacyNotice: text("privacyNotice"),
            // The server rejects the upload unless this is exactly true (DEC-0265).
            rightsConfirmed: values.get("rightsConfirmed") === "yes",
            // Required while review is off (DEC-0252); omitted when unchecked.
            noPaymentsOrAdsConfirmed: values.get("noPaymentsOrAdsConfirmed") === "yes" ? true : undefined,
          });
          if (file.size > ticket.limits.zipBytes)
            throw new Error(`올리는 ZIP 크기 한도 ${size(ticket.limits.zipBytes)}를 넘었습니다 (파일: ${file.name}, ${size(file.size)}).`);
          await api(`/developer/apps/${id}/version-uploads/${ticket.uploadId}`, "PUT", file, undefined, UPLOAD_TIMEOUT_MS);
          navigate(paths.myGames());
        }, "게임 파일을 올렸습니다. 파일 검사가 끝나면 먼저 플레이해 보고 공개하세요.");
      }}>
        {game ? null : (
          <Field label="게임 이름">
            <input name="name" required maxLength={60} readOnly={Boolean(createdId)} />
          </Field>
        )}
        {askCreatorName && (
          <Field label="제작자 이름" hint={`게임 목록과 게임 소개에 모두에게 보입니다. 처음 한 번만 정하고, 내 계정에서 바꿀 수 있습니다. ${CREATOR_NAME_MAX}자 이하.`}>
            <input name="creatorName" required autoComplete="nickname" />
          </Field>
        )}
        {createdId && <p className="notice">게임은 등록했습니다. 아래 정보로 파일만 다시 올리면 됩니다.</p>}
        <Field label="게임 설명">
          <textarea name="description" required maxLength={2000} rows={5} defaultValue={lastDescription} />
        </Field>
        <Field label="웹 게임 ZIP" hint={`ZIP 맨 위에 index.html이 있어야 합니다. 한도: 올리는 ZIP ${size(limits.zipBytes)} · 풀었을 때 ${size(limits.expandedBytes)} · 파일 하나 ${size(limits.fileBytes)} · 파일 ${limits.files.toLocaleString("ko-KR")}개 · 경로 ${limits.pathLength}자`}>
          <input type="file" name="bundle" accept=".zip,application/zip" required onChange={e => setFile(e.target.files?.[0] ?? null)} />
        </Field>
        <fieldset>
          <legend>게임이 쓰는 기능 (필요한 것만)</legend>
          {permissions.map(permission => (
            <label key={permission} className="check">
              <input type="checkbox" name="permissions" value={permission} />
              {permissionLabels[permission]}
            </label>
          ))}
        </fieldset>
        <Field label="외부 서버 주소 (선택)" hint="외부 서버를 쓰는 게임만 https:// 주소를 한 줄에 하나씩 적고 위에서 「외부 서버 이용」을 고릅니다. 적은 주소에만 접속할 수 있습니다.">
          <textarea name="apiOrigins" maxLength={1200} rows={2} />
        </Field>
        <Field label="개인정보 처리 안내 (선택)">
          <textarea name="privacyNotice" maxLength={2000} rows={2} />
        </Field>
        <fieldset>
          <legend>올리기 전 확인</legend>
          <label className="check">
            <input type="checkbox" name="noPaymentsOrAdsConfirmed" value="yes" required={!reviewOn} />
            <span>{NO_PAYMENTS_OR_ADS_TEXTS[NO_PAYMENTS_OR_ADS_TEXT_VERSION]}{reviewOn ? " (검수 중에는 선택)" : ""}</span>
          </label>
          <label className="check">
            <input type="checkbox" name="rightsConfirmed" value="yes" required />
            <span>{RIGHTS_TEXTS[RIGHTS_TEXT_VERSION]}</span>
          </label>
        </fieldset>
        <div className="actions">
          <button type="submit" className="primary" disabled={busy || !file}>올리기</button>
          <Link to={paths.myGames()} className="button">취소</Link>
        </div>
        {busy && <p role="status">게임 파일을 올리고 있습니다. 큰 파일은 시간이 걸릴 수 있습니다.</p>}
      </form>
    </section>
  );
}
