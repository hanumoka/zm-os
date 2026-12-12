import { useState } from "react";
import { IconArrowUpRight, IconChevronRight, IconMessage, IconSearch, IconUsers } from "@tabler/icons-react";
import { Link, paths, type PreviewPage } from "@zm/ui/router";
import { Avatar, Cover, Modal, More, Save, Segments } from "@zm/ui/preview/Kit";
import { featured, menu, openings, threads, titles, works, type Detail, type Open, type Work } from "@zm/ui/preview/catalog";

function Board({ open }: { open: Open }) {
  const [topic, select] = useState("전체");
  return <div className="z-columns">
    <section>
      <div className="z-heading"><h1>커뮤니티</h1></div>
      <Segments label="게시판" choices={["전체", "자유", "개발 질문", "피드백", "자료 공유"]} selected={topic} select={select} />
      <div className="z-rows z-threads">
        {threads.filter(item => topic === "전체" || item.topic === topic).map(item =>
          <button className="z-thread" key={item.title} onClick={() => open({ type: "thread", thread: item })}>
            <Avatar work={item.by} />
            <span><small>{item.topic} · {item.by.studio}</small><strong>{item.title}</strong></span>
            <span className="z-count"><IconMessage size={16} />{item.count}</span>
          </button>)}
      </div>
    </section>
    <aside><div className="z-heading"><h2>이번 주 인기 글</h2></div>
      <div className="z-rows">{threads.slice(0, 3).map((item, i) =>
        <button key={item.title} className="z-thread" onClick={() => open({ type: "thread", thread: item })}>
          <span className="z-code z-accent">0{i + 1}</span>{item.title}
        </button>)}</div>
    </aside>
  </div>;
}

export function Browse({ page, open, saved }: { page: PreviewPage; open: Open; saved: string[] }) {
  const [filter, select] = useState("전체");
  if (page === "board") return <Board open={open} />;
  const isTeam = page === "studios";
  const isLog = page === "logs";
  const isJob = page === "recruit";
  const choices = isTeam ? ["전체", "모집 중"] : isLog ? ["전체", ...works.map(w => w.log.tag)] : ["전체", "체험판", "정식판"];
  const list = (isJob ? openings : works).filter(w => page === "saved" ? saved.includes(w.key) :
    filter === "전체" || (isTeam ? w.job : isLog ? filter === w.log.tag : filter === w.edition));
  return <section className={isLog || isJob ? "z-reading" : ""}>
    <div className="z-heading"><h1>{titles[page]}</h1>
      {isJob ? <More page="studios">스튜디오 보기</More> : page === "saved" ? <More page="projects">프로젝트 보기</More>
        : <Segments choices={choices} selected={filter} select={select} label={titles[page] + " 분류"} />}
    </div>
    {list.length === 0 && <div className="z-empty">보관한 게임이 없습니다. <Link to={paths.preview()}>게임 둘러보기</Link></div>}
    <div className={isLog || isJob ? "z-rows" : "z-gallery"}>
      {list.map(w => isLog || isJob ?
        <button key={w.key} className="z-entry" onClick={() => open({ type: isJob ? "job" : "log", work: w })}>
          <span>
            <span className="z-person"><Avatar work={w} />{w.studio}<small>{isJob ? w.job?.tools : w.log.date + " · " + w.log.tag}</small></span>
            <strong>{isJob ? w.job?.role + " 모집" : w.log.title}</strong>
            <span className="z-desc">{isJob ? w.job?.text : w.log.body}</span>
          </span>
          <Cover work={w} />
        </button>
        : <button className="z-project" key={w.key} onClick={() => open({ type: isTeam ? "studio" : "game", work: w })}>
          <Cover work={w} />
          <span>
            <span className="z-person"><Avatar work={w} /><span><strong>{isTeam ? w.studio : w.title}</strong>
              <small>{isTeam ? w.title : w.studio}</small></span>
              {isTeam && w.job && <span className="z-status">모집 중</span>}</span>
            <span className="z-desc">{isTeam ? w.team : w.intro}</span>
            <small>{isTeam ? "멤버 " + w.people + "명 · " + w.engine : w.genre + " · " + w.edition + " · v" + w.version}</small>
          </span>
        </button>)}
    </div>
  </section>;
}

function Search({ open }: { open: Open }) {
  const [text, set] = useState("");
  const matches = works.filter(w => (w.title + " " + w.studio).includes(text.trim()));
  return <>
    <label className="z-input"><IconSearch size={19} />
      <input type="search" aria-label="검색어" placeholder="게임 또는 스튜디오 이름" value={text} onChange={e => set(e.target.value)} />
    </label>
    {matches.length === 0 && <p>일치하는 게임이나 스튜디오가 없습니다.</p>}
    {matches.map(w => <div key={w.key} className="z-line z-result">
      <button className="z-person" onClick={() => open({ type: "game", work: w })}><Cover work={w} />{w.title}</button>
      <button className="z-more" onClick={() => open({ type: "studio", work: w })}>{w.studio}<IconChevronRight size={14} /></button>
    </div>)}
  </>;
}

export function Details({ detail, open, close, saved, toggle }: {
  detail: Detail; open: Open; close: () => void; saved: string[]; toggle: (work: Work) => void;
}) {
  if (detail.type === "search") return <Modal title="검색" close={close}><Search open={open} /></Modal>;
  const w = detail.type === "thread" ? detail.thread.by : detail.work;
  const [title, meta, text] = detail.type === "thread" ? [detail.thread.title, detail.thread.topic, detail.thread.text]
    : detail.type === "log" ? [w.log.title, w.log.date + " · " + w.log.tag, w.log.body]
    : detail.type === "studio" ? [w.studio, "멤버 " + w.people + "명 · " + w.engine, w.team]
    : detail.type === "job" ? [w.job?.role + " 모집", w.title + " · " + w.job?.tools, w.job?.text]
    : [w.title, w.genre + " · " + w.edition + " · v" + w.version, w.intro];
  return <Modal title={title} close={close}>
    {detail.type !== "thread" && <Cover work={w} />}
    <div className="z-line z-by">
      {detail.type === "studio" ? <span className="z-person"><Avatar work={w} />{w.studio}</span>
        : <button className="z-person" onClick={() => open({ type: "studio", work: w })}><Avatar work={w} />{w.studio}</button>}
      <small>{meta}</small>
    </div>
    <p>{text}</p>
    <div className="z-tools">
      {detail.type === "game" ? <>
        <Save work={w} saved={saved.includes(w.key)} toggle={() => toggle(w)} />
        <button className="z-outline" onClick={() => open({ type: "log", work: w })}>개발 일지</button>
        <small>시안에서는 플레이할 수 없습니다.</small>
      </> : <>
        <button className="z-primary" onClick={() => open({ type: "game", work: w })}>{w.title} 보기</button>
        {detail.type === "studio" && w.job && <button className="z-outline" onClick={() => open({ type: "job", work: w })}>모집 공고</button>}
        {detail.type === "job" && <button disabled className="z-outline">지원하기</button>}
      </>}
    </div>
  </Modal>;
}

export function Guide({ open }: { open: Open }) {
  const [edition, select] = useState("전체");
  const [saved, save] = useState(false);
  return <div className="z-guide">
    <div className="z-heading"><h1>디자인 시스템</h1><a className="z-outline" href={paths.adminPreview()}>Admin 시안<IconArrowUpRight size={16} /></a></div>
    <section><h2>주요 화면</h2>
      <div className="z-tools">{Object.entries(menu).map(([key, name]) =>
        <Link key={key} className="z-outline" to={paths.preview(key as PreviewPage)}>{name}</Link>)}
        <Link className="z-outline" to={paths.preview("saved")}>보관함</Link></div>
    </section>
    <section><h2>색상</h2><div className="z-swatches">
      {Object.entries({ base: "배경", panel: "표면", edge: "경계", text: "본문", dim: "보조", accent: "강조", good: "정상", warn: "검토", bad: "제한" })
        .map(([key, label]) => <div key={key}>
          <span style={{ backgroundColor: "var(--z-" + key + ")" }} />
          {label}<small className="z-code">{getComputedStyle(document.documentElement).getPropertyValue("--z-" + key)}</small>
        </div>)}
    </div></section>
    <section><h2>글자</h2><div className="z-type">
      <strong>심야 수신국</strong><small>Pretendard Variable · 56 / 840</small>
      <h2>이번 주의 게임</h2><small>화면 제목 · 30 / 760</small>
      <p>불이 꺼진 항구에서, 마지막으로 남은 전파를 찾는다.</p><small>본문 · 16 / 480</small>
      <span className="z-code">build 0.3.1</span><small>버전과 날짜 · 고정폭 12</small>
    </div></section>
    <section><h2>버튼과 상태</h2><div className="z-tools">
      <button className="z-primary" onClick={() => open({ type: "game", work: featured })}>게임 보기</button>
      <button className="z-outline" onClick={() => open({ type: "studio", work: featured })}><IconUsers size={18} />스튜디오</button>
      <Save work={featured} saved={saved} toggle={() => save(!saved)} />
      <button className="z-outline" disabled>지원하기</button>
      <Segments label="분류 예시" choices={["전체", "체험판", "정식판"]} selected={edition} select={select} />
      <span className="z-status">공개</span><span className="z-status review">검토 중</span><span className="z-status stop">중지</span>
    </div></section>
    <section><h2>레이아웃</h2><div>
      <div className="z-sample"><span>게임과 프로젝트</span><span>일지와 모집</span></div>
      <p>콘텐츠 최대 폭 1,320px · 기본 간격 4px · 카드 모서리 10px</p>
      <small>화면이 940px 이하이면 두 열을 위아래로 배치합니다. Admin에서는 왼쪽 메뉴가 상단으로 이동합니다.</small>
    </div></section>
  </div>;
}
