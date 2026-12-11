import { useCallback, useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import type { UserView } from "@zm/platform-contracts";
import { api, ApiError, errorMessage, setCsrf } from "./api";
import { OperatorPage } from "./OperatorPage";
import type { RunAction } from "./types";
import "./styles.css";

function Admin(): React.JSX.Element {
  const [user, setUser] = useState<UserView | null>(null);
  const [ready, setReady] = useState(false);
  const [revision, setRevision] = useState(0);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const request = useRef(0);
  const acting = useRef(false);
  const refresh = useCallback(async (): Promise<void> => {
    const sequence = ++request.current;
    let current: UserView | null = null;
    try {
      current = await api<UserView>("/me");
    } catch (cause) {
      if (sequence !== request.current) return;
      if (!(cause instanceof ApiError && cause.status === 401)) setError(errorMessage(cause));
    }
    if (sequence !== request.current) return;
    setCsrf(current?.csrf ?? "");
    setUser(current);
    setReady(true);
    setRevision(value => value + 1);
  }, []);
  useEffect(() => {
    void refresh();
    const onFocus = (): void => { if (!document.hidden) void refresh(); };
    window.addEventListener("focus", onFocus);
    document.addEventListener("visibilitychange", onFocus);
    return () => {
      request.current += 1;
      window.removeEventListener("focus", onFocus);
      document.removeEventListener("visibilitychange", onFocus);
    };
  }, [refresh]);
  const run: RunAction = async (action, success) => {
    if (acting.current) return;
    acting.current = true;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      await action();
      setMessage(success ?? "");
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      await refresh();
      acting.current = false;
      setBusy(false);
    }
  };
  return <div className="community">
    <a className="skip-link" href="#admin-main">본문으로 건너뛰기</a>
    <header className="community-header"><a className="community-logo" href="/admin/">zm-os Admin</a>
      <div className="community-account"><a href="/">클라이언트 웹</a>
        {user && <button type="button" className="small" disabled={busy} onClick={() => void run(() => api("/logout", "POST", {}))}>로그아웃</button>}
      </div>
    </header>
    <main className="community-main" id="admin-main">
      {error && <p role="alert" className="notice error">{error}</p>}
      {message && user?.operator && <p role="status" className="notice success">{message}</p>}
      <OperatorPage key={user?.id ?? "guest"} user={user} ready={ready} busy={busy} revision={revision} run={run} />
    </main>
  </div>;
}

createRoot(document.getElementById("root")!).render(<Admin />);
