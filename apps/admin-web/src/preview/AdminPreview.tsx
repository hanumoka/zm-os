import { useState } from "react";
import {
  IconArrowUpRight, IconBuildingCommunity, IconChevronRight, IconDeviceGamepad2, IconFlag,
  IconLayoutDashboard, IconMessages, IconSearch, IconUsers,
} from "@tabler/icons-react";
import { paths } from "@zm/ui/router";
import { Avatar, Brand, Modal, Segments } from "@zm/ui/preview/Kit";
import { threads, works, type Work } from "@zm/ui/preview/catalog";
import "./admin.css";

const members = ["나루", "모노", "우편배달부", "페일", "무전기", "카세트", "포자", "별가루"];
const reports = [
  ["홍보 글이 반복해서 올라옵니다", "커뮤니티", "검토 중"],
  ["게임 소개에 외부 광고 링크가 있어요", "게임", "접수"],
  ["모집이 끝난 공고입니다", "스튜디오", "접수"],
  ["다른 창작자의 이미지를 사용했어요", "게임", "처리 완료"],
];
type Row = { name: string; info: string; status: string; work: Work; date: string };
function row(index: number, name: string, info: string, status: string): Row {
  return { name, info, status, work: works[index % works.length]!, date: "2026.12." + String(12 - index).padStart(2, "0") };
}
const areas = [
  { key: "overview", label: "운영 현황", icon: IconLayoutDashboard, group: "", rows: [] },
  { key: "members", label: "회원 관리", icon: IconUsers, group: "계정 ID",
    rows: members.map((name, i) => row(i, name, "maker" + (i + 1) + "@example.com", i === 5 ? "이용 정지" : "활동 중")) },
  { key: "games", label: "게임 관리", icon: IconDeviceGamepad2, group: "제작자",
    rows: works.map((w, i) => row(i, w.title, w.studio, "공개")) },
  { key: "studios", label: "스튜디오 관리", icon: IconBuildingCommunity, group: "대표 프로젝트",
    rows: works.map((w, i) => row(i, w.studio, w.title, w.job ? "모집 중" : "활동 중")) },
  { key: "posts", label: "게시물 관리", icon: IconMessages, group: "게시판",
    rows: threads.map((t, i) => ({ ...row(i, t.title, t.topic, "공개"), work: t.by })) },
  { key: "reports", label: "신고함", icon: IconFlag, group: "신고 대상",
    rows: reports.map((r, i) => row(i, r[0]!, r[1]!, r[2]!)) },
];
const queue = areas[5]!;
const stats = [
  ["회원", "1,284", "오늘 +23", "members"], ["공개 게임", "316", "오늘 +8", "games"],
  ["스튜디오", "86", "오늘 +4", "studios"], ["미처리 신고", "3", "검토 중 1", "reports"],
];
const activity = [8, 13, 11, 18, 14, 22, 15, 16, 20, 26, 19, 32, 27, 23];

function Records({ area }: { area: typeof areas[number] }) {
  const [query, set] = useState("");
  const [filter, select] = useState("전체");
  const [selected, show] = useState<Row | null>(null);
  const states = Array.from(new Set(area.rows.map(r => r.status)));
  const rows = area.rows.filter(r => (filter === "전체" || filter === r.status) &&
    (r.name + " " + r.info).toLowerCase().includes(query.toLowerCase().trim()));
  return <>
    <div className="z-line a-options">
      <label className="z-input"><IconSearch size={18} />
        <input aria-label="목록 검색" placeholder={"이름 또는 " + area.group + " 검색"} type="search" value={query} onChange={e => set(e.target.value)} />
      </label>
      {states.length > 1 && <Segments choices={["전체", ...states]} selected={filter} select={select} label="상태 선택" />}
    </div>
    <div className="a-grid a-labels"><span>{area === queue ? "신고 내용" : area.key === "posts" ? "제목" : "이름"}</span>
      <span>{area.group}</span><span>상태</span><span>최근 변경일</span></div>
    {rows.map(r => <button className="a-grid" key={r.name} onClick={() => show(r)}>
      <span><Avatar work={r.work} />{r.name}</span><span>{r.info}</span>
      <span className={"z-status" + (r.status === "이용 정지" ? " stop" : ["접수", "검토 중"].includes(r.status) ? " review" : "")}>{r.status}</span>
      <span className="z-code">{r.date}</span><IconChevronRight size={17} />
    </button>)}
    {!rows.length && <p className="z-empty">검색 조건에 맞는 항목이 없습니다.</p>}
    {selected && <Modal title={selected.name} close={() => show(null)}>
      <dl>{[[area.group, selected.info], ["상태", selected.status], ["최근 변경일", selected.date]].map(([key, value]) =>
        <div key={key} className="z-line"><dt>{key}</dt><dd>{value}</dd></div>)}</dl>
      <small>미리보기용 데이터입니다. 실제 운영 기록에는 영향을 주지 않습니다.</small>
    </Modal>}
  </>;
}

function Overview() {
  return <>
    <div className="a-stats">{stats.map(([name, value, note, key]) =>
      <a href={paths.adminPreview(key)} key={name}>
        <span className="z-line">{name}<IconChevronRight size={16} /></span>
        <strong>{value}</strong><small>{note}</small>
      </a>)}</div>
    <div className="a-today">
      <section>
        <div className="z-heading"><h2>신규 가입</h2><small>최근 14일 · 명</small></div>
        <div className="a-chart">{activity.map((value, i) =>
          <div key={i}><small>{value}</small><i style={{ height: value * 5 }} /></div>)}</div>
        <div className="z-line"><small>11.29</small><small>12.05</small><small>12.12</small></div>
      </section>
      <section><div className="z-heading"><h2>최근 공개 게임</h2>
        <a className="z-more" href={paths.adminPreview("games")}>모두 보기<IconChevronRight size={15} /></a></div>
        {works.map(w => <div className="z-line a-release" key={w.key}><span className="z-person"><Avatar work={w} />{w.title}</span><small>{w.studio}</small></div>)}
      </section>
    </div>
    <div className="z-heading"><h2>최근 신고</h2><a className="z-more" href={paths.adminPreview("reports")}>신고함<IconChevronRight size={15} /></a></div>
    <Records area={queue} />
  </>;
}

export default function AdminPreview({ page }: { page: string }) {
  const current = areas.find(a => a.key === page) ?? areas[0]!;
  return <div className="zm z-admin">
    <header className="z-header"><div className="z-wrap z-bar">
      <Brand admin />
      <div className="z-tools">
        <small>시안 · 예시 데이터</small>
        <a className="z-outline" href={paths.preview()}>클라이언트 시안<IconArrowUpRight size={16} /></a>
      </div>
    </div></header>
    <div className="a-layout z-wrap">
      <nav aria-label="운영 메뉴">
        {areas.map(({ key, label, icon: Icon }) => <a key={key} href={paths.adminPreview(key)} aria-current={current.key === key ? "page" : undefined}>
          <Icon size={20} />{label}{key === "reports" && <small>3</small>}
        </a>)}
        <a href={paths.preview("design")}>디자인 시스템<IconArrowUpRight size={17} /></a>
        <a href={paths.admin()}>실제 Admin<IconArrowUpRight size={17} /></a>
      </nav>
      <main>
        <div className="z-heading"><h1>{current.label}</h1><small className="z-code">2026.12.12</small></div>
        {current.key === "overview" ? <Overview /> : <Records area={current} />}
      </main>
    </div>
  </div>;
}
