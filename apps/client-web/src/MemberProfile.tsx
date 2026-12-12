import { useState } from "react";
import { profileNameSchema, type UserView } from "@zm/platform-contracts";
import { api } from "@zm/api-client";
import { Field, SectionTitle } from "@zm/ui/components";
import { Link, paths } from "@zm/ui/router";
import type { RunAction } from "@zm/ui/types";

export function MemberProfile({ user, ready, busy, run }: {
  user: UserView | null; ready: boolean; busy: boolean; run: RunAction;
}): React.JSX.Element {
  const [draft, setDraft] = useState<string | null>(null);
  if (!ready) return <p role="status">프로필을 불러오는 중입니다.</p>;
  if (!user) return <section><SectionTitle title="내 프로필" /><Link className="button primary" to={paths.login(paths.profile())}>로그인하고 프로필 열기</Link></section>;
  const name = draft ?? user.profileName ?? "";
  return <section className="member-profile">
    <SectionTitle title="내 프로필" />
    {user.emailAddress && <p>계정 이메일 <strong>{user.emailAddress}</strong></p>}
    <p>현재 활동명 <strong>{user.profileName ?? "미설정"}</strong></p>
    <form onSubmit={event => {
      event.preventDefault();
      void run(async () => {
        const value = profileNameSchema.safeParse(name);
        if (!value.success) throw new Error(value.error.issues[0]?.message ?? "활동명을 확인해 주세요.");
        await api("/me/profile", "PUT", { profileName: value.data });
        setDraft(null);
      }, "활동명을 저장했습니다.");
    }}>
      <Field label="활동명" hint="커뮤니티에서 사용할 이름입니다. 최대 40자까지 입력할 수 있습니다.">
        <input autoComplete="nickname" required value={name} onChange={event => setDraft(event.target.value)}
          disabled={busy || user.status !== "active" || user.requiresReauth} />
      </Field>
      <button type="submit" className="primary" disabled={busy || user.status !== "active" || user.requiresReauth || !name.trim() || name.trim() === user.profileName}>활동명 저장</button>
    </form>
  </section>;
}
