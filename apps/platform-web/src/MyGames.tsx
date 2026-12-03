import { useEffect, useState } from "react";
import type { AppSessionView, GameReviewSettingView, UserView } from "@zm/platform-contracts";
import { api, errorMessage } from "./api";
import { AppRunner } from "./AppRunner";
import { Empty, Status } from "./components";
import { Link, currentPath, paths } from "./router";
import type { AppVersion, ManagedApp, RunAction } from "./types";
import { VersionPreview } from "./VersionPreview";
const checking = ["pending", "queued", "running"];
/**
 * The owner's games (zm-docs DEC-0252, S14): each version's state, preview of unpublished versions
 * by the owner only, and direct publication while review is off. Unpublish and delete come in
 * DEC-0274 step 4.
 */
export function MyGames({
  user,
  revision,
  busy,
  run,
}: {
  user: UserView | null;
  revision: number;
  busy: boolean;
  run: RunAction;
}): React.JSX.Element {
  const [games, setGames] = useState<ManagedApp[] | null>(null);
  const [reviewOn, setReviewOn] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [preview, setPreview] = useState<AppSessionView | null>(null);
  const userId = user?.id;
  const active = user?.status === "active" && !user.requiresReauth;
  useEffect(() => {
    if (!userId || !active) return;
    let current = true;
    void Promise.all([
      api<ManagedApp[]>("/developer/apps"),
      api<GameReviewSettingView>("/developer/game-version-review"),
    ]).then(([apps, review]) => {
      if (!current) return;
      setGames(apps);
      setReviewOn(review.enabled);
      setLoadError("");
    }).catch(e => { if (current) setLoadError(errorMessage(e)); });
    return (): void => { current = false; };
  }, [userId, active, revision]);
  if (!user)
    return <Empty><Link to={paths.login(currentPath())} className="button primary">로그인하고 내 게임 보기</Link></Empty>;
  if (!active) return <p className="error-text">지금 계정 상태로는 게임을 관리할 수 없습니다. 내 계정에서 확인해 주세요.</p>;
  if (preview)
    return <AppRunner session={preview} user={user} authorizationRevision={revision} closeLabel="확인 끝내기"
      onClose={() => setPreview(null)} />;
  return (
    <>
      <div className="community-title with-action">
        <div>
          <h1>내 게임</h1>
          <p>
            올린 버전은 공개 전까지 나만 플레이해 볼 수 있습니다.{" "}
            {reviewOn
              ? "지금은 운영자 검수가 켜져 있어 승인된 버전만 공개할 수 있습니다."
              : "검사를 통과한 버전은 운영자 승인 없이 바로 공개할 수 있습니다."}
          </p>
        </div>
        <Link to={paths.newGame()} className="button primary">새 게임 올리기</Link>
      </div>
      {loadError && <p role="alert" className="error-text">{loadError}</p>}
      {games === null ? (
        !loadError && <p role="status">내 게임을 불러오고 있습니다…</p>
      ) : games.length === 0 ? (
        <Empty>아직 올린 게임이 없습니다. 「새 게임 올리기」로 첫 게임을 올려 보세요.</Empty>
      ) : (
        <ul className="my-games">
          {games.map(game => (
            <li key={game.id}>
              <MyGame game={game} reviewOn={reviewOn} revision={revision} busy={busy} run={run} onPreview={setPreview} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
function gameState(game: ManagedApp): string {
  if (game.closed) return "종료됨";
  if (game.availability !== "allowed") return "운영자가 중지함";
  if (game.published) return "공개 중";
  return game.currentVersionId ? "공개 중단됨" : "공개 전";
}
function MyGame({
  game,
  reviewOn,
  revision,
  busy,
  run,
  onPreview,
}: {
  game: ManagedApp;
  reviewOn: boolean;
  revision: number;
  busy: boolean;
  run: RunAction;
  onPreview: (session: AppSessionView) => void;
}): React.JSX.Element {
  const [versions, setVersions] = useState<AppVersion[]>([]);
  const [loadError, setLoadError] = useState("");
  const [tick, setTick] = useState(0);
  const stopped = game.availability !== "allowed";
  useEffect(() => {
    let current = true;
    void api<AppVersion[]>(`/developer/apps/${game.id}/versions`)
      .then(result => { if (current) { setVersions(result); setLoadError(""); } })
      .catch(e => { if (current) setLoadError(errorMessage(e)); });
    return (): void => { current = false; };
  }, [game.id, revision, tick]);
  // Refresh while the bundle check is still running.
  const pending = versions.some(version => checking.includes(version.validationStatus));
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => setTick(value => value + 1), 2000);
    return (): void => clearTimeout(timer);
  }, [pending, tick]);
  return (
    <article className="my-game" aria-labelledby={`game-${game.id}`}>
      <header className="my-game-heading">
        <h2 id={`game-${game.id}`}>{game.name}</h2>
        <span className={`game-state${stopped ? " is-stopped" : ""}`}>{gameState(game)}</span>
        {game.published && !stopped && !game.closed && <Link to={paths.game(game.id)}>게임 소개 보기</Link>}
        {!game.closed && <Link to={paths.newVersion(game.id)} className="button small">새 버전 올리기</Link>}
      </header>
      {stopped && !game.closed && (
        <p className="notice error">운영자가 이 게임을 중지했습니다. 목록과 소개에 나오지 않고 플레이할 수 없습니다. 중지는 운영자만 풀 수 있습니다.</p>
      )}
      {loadError && <p role="alert" className="error-text">{loadError}</p>}
      {versions.length === 0 ? (
        <p className="muted">올린 버전이 없습니다.</p>
      ) : (
        <ul className="version-list" aria-label={`${game.name} 버전`}>
          {versions.map(version => {
            const live = game.currentVersionId === version.id && game.published;
            const publishable = !live && !game.closed && !stopped && version.validationStatus === "passed" &&
              (reviewOn ? version.reviewStatus === "approved" : Boolean(version.noPaymentsAdsConfirmedBy) && version.reviewStatus !== "rejected");
            return (
              <li key={version.id}>
                <strong>버전 {version.manifest?.version ?? "?"}</strong>
                <span className="version-state">
                  {live ? "지금 공개 중" : game.currentVersionId === version.id ? "공개 중단된 버전" : "공개 전"}
                </span>
                {version.validationStatus !== "passed" && <Status value={version.validationStatus} />}
                {reviewOn && <Status value={version.reviewStatus} />}
                {version.validationError && <p className="error-text">{version.validationError}</p>}
                {version.reason && <p>검수 안내: {version.reason}</p>}
                {!reviewOn && !version.noPaymentsAdsConfirmedBy && (
                  <p className="muted">올릴 때 유료 판매·광고 없음을 확인하지 않은 버전이라 공개할 수 없습니다.</p>
                )}
                <div className="actions">
                  <VersionPreview version={version} busy={busy} run={run} onLaunch={onPreview} variant="owner"
                    disabled={stopped || Boolean(game.closed)} />
                  {reviewOn && (
                    <button type="button" disabled={busy || game.closed || version.validationStatus !== "passed" ||
                      ["in_review", "approved"].includes(version.reviewStatus)}
                    onClick={() => { void run(() => api(`/developer/versions/${version.id}/submit`, "POST", {}), "검수를 요청했습니다."); }}>
                      검수 요청
                    </button>
                  )}
                  {!live && (
                    <button type="button" className="primary" disabled={busy || !publishable} onClick={() => {
                      void run(() => api(`/developer/apps/${game.id}/releases`, "POST", { versionId: version.id, revision: game.revision }),
                        `「${game.name}」 버전 ${version.manifest?.version ?? ""}을 공개했습니다.`);
                    }}>
                      이 버전 공개
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </article>
  );
}
