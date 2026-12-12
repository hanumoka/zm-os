import { useEffect, useState } from "react";
import {
  GAME_IMAGE_LIMITS,
  GAME_IMAGE_TYPES,
  RIGHTS_TEXTS,
  RIGHTS_TEXT_VERSION,
  type GameImageView,
  type GamePageItemsView,
} from "@zm/platform-contracts";
import { api, errorMessage, uploadGameImage } from "@zm/api-client";
import type { RunAction } from "@zm/ui/types";

/** Accept list for the file picker; the server checks the content again (DEC-0268). */
export const IMAGE_ACCEPT = GAME_IMAGE_TYPES.join(",");
const MB = 1024 * 1024;
/**
 * Quick check before sending, for a clear message. Returns the problem or "". The server repeats
 * every check with the file content, so this is only a convenience.
 */
export function imageProblem(file: File): string {
  if (!(GAME_IMAGE_TYPES as readonly string[]).includes(file.type))
    return `${file.name}: PNG, JPEG, WebP 그림만 올릴 수 있습니다.`;
  if (file.size > GAME_IMAGE_LIMITS.bytes)
    return `${file.name}: 그림 파일 하나는 ${GAME_IMAGE_LIMITS.bytes / MB} MB 이하여야 합니다.`;
  return "";
}
export const IMAGE_HINT = `PNG·JPEG·WebP, 파일 하나 ${GAME_IMAGE_LIMITS.bytes / MB} MB·가로세로 ${GAME_IMAGE_LIMITS.side}픽셀 이하.`;

/**
 * Cover and screenshots of one game in game management (zm-docs S14, DEC-0268 2). The owner sees
 * the images in any state but deleted, through the owner-only image route.
 */
export function GamePageImages({
  gameId,
  gameName,
  revision,
  busy,
  run,
}: {
  gameId: string;
  gameName: string;
  revision: number;
  busy: boolean;
  run: RunAction;
}): React.JSX.Element {
  const [items, setItems] = useState<GamePageItemsView | null>(null);
  const [loadError, setLoadError] = useState("");
  const [rights, setRights] = useState(false);
  useEffect(() => {
    let current = true;
    void api<GamePageItemsView>(`/developer/apps/${gameId}/page`)
      .then(result => { if (current) { setItems(result); setLoadError(""); } })
      .catch(e => { if (current) setLoadError(errorMessage(e)); });
    return (): void => { current = false; };
  }, [gameId, revision]);
  if (loadError) return <p role="alert" className="error-text">{loadError}</p>;
  if (!items) return <p role="status">소개 그림을 불러오고 있습니다…</p>;
  const room = items.screenshotLimit - items.screenshots.length;
  const upload = (kind: "cover" | "screenshot", files: File[]): void => {
    void run(async () => {
      if (files.length > Math.max(room, 0) && kind === "screenshot")
        throw new Error(`스크린샷은 최대 ${items.screenshotLimit}장까지 올릴 수 있습니다. 지금 ${Math.max(room, 0)}장 더 올릴 수 있습니다.`);
      for (const file of files) {
        const problem = imageProblem(file);
        if (problem) throw new Error(problem);
      }
      for (const file of files) await uploadGameImage<GameImageView>(gameId, kind, file);
    }, kind === "cover" ? "대표 이미지를 올렸습니다." : "스크린샷을 올렸습니다.");
  };
  const remove = (image: GameImageView): void => {
    void run(() => api(`/developer/apps/${gameId}/images/${image.id}`, "DELETE"), "그림을 지웠습니다.");
  };
  const cover = items.cover;
  return (
    <section className="page-images" aria-label={`${gameName} 소개 그림`}>
      <p className="muted">{IMAGE_HINT} 공개 중인 동안에만 게임 소개에 보입니다.</p>
      <label className="check">
        <input type="checkbox" checked={rights} onChange={e => setRights(e.target.checked)} />
        <span>{RIGHTS_TEXTS[RIGHTS_TEXT_VERSION]}</span>
      </label>
      <h3>대표 이미지</h3>
      {cover ? (
        <ul className="page-image-list">
          <li>
            <figure>
              <img src={cover.url} alt={`${gameName} 대표 이미지`} />
              <figcaption>
                <span>{cover.width}×{cover.height}</span>
                <button type="button" className="small" disabled={busy} onClick={() => remove(cover)}>대표 이미지 지우기</button>
              </figcaption>
            </figure>
          </li>
        </ul>
      ) : <p className="muted">대표 이미지가 없습니다. 목록과 소개에는 이름 첫 글자가 보입니다.</p>}
      <label className="field">
        <span>{cover ? "대표 이미지 바꾸기" : "대표 이미지 올리기"}</span>
        <input type="file" accept={IMAGE_ACCEPT} disabled={busy || !rights}
          onChange={e => { const files = [...(e.target.files ?? [])]; e.target.value = ""; if (files.length) upload("cover", files); }} />
      </label>
      <h3>스크린샷 ({items.screenshots.length} / {items.screenshotLimit}장)</h3>
      {items.screenshots.length > 0 && (
        <ul className="page-image-list" aria-label={`${gameName} 스크린샷`}>
          {items.screenshots.map((image, index) => (
            <li key={image.id}>
              <figure>
                <img src={image.url} alt={`${gameName} 스크린샷 ${index + 1}`} />
                <figcaption>
                  <span>{index + 1}번 · {image.width}×{image.height}</span>
                  <button type="button" className="small" disabled={busy} onClick={() => remove(image)}>스크린샷 {index + 1} 지우기</button>
                </figcaption>
              </figure>
            </li>
          ))}
        </ul>
      )}
      {room > 0 ? (
        <label className="field">
          <span>스크린샷 올리기</span>
          <input type="file" accept={IMAGE_ACCEPT} multiple disabled={busy || !rights}
            onChange={e => { const files = [...(e.target.files ?? [])]; e.target.value = ""; if (files.length) upload("screenshot", files); }} />
          <small>{room}장 더 올릴 수 있습니다.</small>
        </label>
      ) : <p className="muted">스크린샷을 최대 {items.screenshotLimit}장까지 올렸습니다. 더 올리려면 하나를 지우세요.</p>}
      {!rights && <p className="muted">그림을 올리려면 먼저 위의 권리 확인에 체크하세요.</p>}
    </section>
  );
}
