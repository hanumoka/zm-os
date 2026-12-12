import { useEffect, useState } from "react";
import type { PublicGameSummary } from "@zm/platform-contracts";
import { api, errorMessage } from "@zm/api-client";
import { Empty } from "@zm/ui/components";
import { Link, paths } from "@zm/ui/router";
/**
 * First screen: public games, newest publication first, searched by name only
 * (zm-docs DEC-0234, DEC-0269). No category, genre or sort menu.
 */
export function GameList({ revision }: { revision: number }): React.JSX.Element {
  const [q, setQ] = useState("");
  const [games, setGames] = useState<PublicGameSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  useEffect(() => {
    let active = true;
    setLoading(true);
    const timer = setTimeout(() => {
      void api<PublicGameSummary[]>(`/games?${new URLSearchParams({ q: q.trim() })}`)
        .then(result => { if (active) { setGames(result); setLoadError(""); } })
        .catch(e => { if (active) setLoadError(errorMessage(e)); })
        .finally(() => { if (active) setLoading(false); });
    }, 180);
    return (): void => { active = false; clearTimeout(timer); };
  }, [q, revision]);
  return (
    <>
      <div className="community-title">
        <h1>게임</h1>
        <p>최근에 공개된 게임부터 보여 줍니다. 모든 게임은 무료입니다.</p>
      </div>
      <form className="game-search" role="search" onSubmit={e => e.preventDefault()}>
        <label>
          <span className="sr-only">게임 이름 검색</span>
          <input type="search" placeholder="게임 이름으로 찾기" maxLength={100} value={q} onChange={e => setQ(e.target.value)} />
        </label>
      </form>
      {loadError ? (
        <p role="alert" className="error-text">{loadError}</p>
      ) : loading && games.length === 0 ? (
        <p role="status">게임을 불러오고 있습니다…</p>
      ) : games.length === 0 ? (
        <Empty>{q.trim() ? "이름이 맞는 공개 게임이 없습니다." : "아직 공개된 게임이 없습니다."}</Empty>
      ) : (
        <ul className="game-grid" aria-label="공개 게임 목록" aria-busy={loading}>
          {games.map(game => (
            <li key={game.id}>
              <Link to={paths.game(game.id)} className="game-card">
                {/* DEC-0268: the cover image, served from our API origin only while the game is public. */}
                {game.coverUrl ? (
                  <img className="game-thumb" src={game.coverUrl} alt="" loading="lazy" decoding="async" />
                ) : (
                  <span className="game-thumb" aria-hidden="true">{game.name.slice(0, 1)}</span>
                )}
                <strong className="game-card-name">{game.name}</strong>
                {game.creatorName && <span className="game-card-creator">{game.creatorName}</span>}
                <span className="game-card-meta">버전 {game.version} · <span className="free">무료</span></span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
