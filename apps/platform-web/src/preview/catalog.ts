import type { PreviewPage } from "../router";

export const menu: Partial<Record<PreviewPage, string>> = {
  home: "둘러보기", logs: "개발 일지", studios: "스튜디오", projects: "프로젝트", recruit: "팀원 모집", board: "커뮤니티",
};
export const titles = { ...menu, saved: "보관함", design: "디자인 시스템" };

export interface Work {
  key: string;
  title: string;
  studio: string;
  people: number;
  genre: string;
  version: string;
  edition: "체험판" | "정식판";
  intro: string;
  team: string;
  engine: string;
  job?: { role: string; text: string; tools: string };
  log: { date: string; title: string; tag: string; body: string };
}

export const featured: Work = {
  key: "harbor", title: "심야 수신국", studio: "소점 스튜디오", people: 4,
  genre: "픽셀 어드벤처", edition: "체험판", version: "0.3.1", engine: "Godot",
  intro: "섬의 발전기가 멈춘 밤, 항구의 수신기를 돌려 마지막 교신을 찾아보세요.",
  team: "오래된 기계와 낯선 소리로 이야기를 만드는 네 사람입니다.",
  job: { role: "사운드 디자이너", text: "다이얼을 돌릴 때 변하는 잡음과 항구의 환경음을 함께 설계할 분을 찾습니다. 매주 수요일 저녁에 온라인에서 만나요.", tools: "FMOD · Godot" },
  log: { date: "12.11", tag: "오디오", title: "항구의 잡음을 주파수별로 나눴습니다",
    body: "부두의 크레인과 등대에서 서로 다른 신호를 보내도록 바꿨습니다. 수신기가 목표 주파수에 가까워질수록 파형이 고르게 표시됩니다. 이번 체험판에서는 등대와 정비선, 두 곳의 교신을 찾을 수 있습니다." },
};
export const recent: Work[] = [
  {
    key: "tram", title: "노을선 7호", studio: "늦은 차고", people: 2,
    genre: "리듬 드라이빙", edition: "정식판", version: "1.0.2", engine: "Unity",
    intro: "노을이 지기 전에 종점에 도착하세요. 바퀴의 박자에 맞춰 전차를 몰고 오래된 도시를 횡단합니다.",
    team: "퇴근 후에 만나, 음악에 맞춰 움직이는 게임을 만듭니다.",
    log: { date: "12.10", tag: "조작감", title: "급커브에서도 박자가 끊기지 않도록",
      body: "전차가 커브에 진입할 때 소리와 차체가 살짝 어긋났습니다. 바퀴 회전과 효과음이 같은 박자를 따르도록 맞추고, 해질녘 첫 노선을 다시 달려봤습니다." },
  },
  {
    key: "post", title: "이끼 우체국", studio: "이끼손 작업실", people: 3,
    genre: "숲 생활 시뮬레이션", edition: "체험판", version: "0.4.0", engine: "Godot",
    intro: "작은 숲속의 우체부가 되어 버섯 마을에 편지를 전하고 이웃의 정원을 가꿔요.",
    team: "낮과 밤이 바뀌는 작은 숲과 그곳에 사는 이웃들을 그립니다.",
    job: { role: "2D 애니메이터", text: "버섯 마을 주민의 걸음과 표정을 함께 그려요. 32픽셀 캐릭터에 작은 동작을 더하는 작업입니다. 주말에 온라인으로 작업해요.", tools: "Aseprite · Godot" },
    log: { date: "12.09", tag: "아트", title: "해가 지면 버섯 우편함에 불이 켜져요",
      body: "밤길에 편지를 놓고 갈 자리를 쉽게 찾도록 우편함 주변에 반딧불을 두었습니다. 작은 화면에서도 우편함이 배경에 묻히지 않는지 살펴보고 있습니다." },
  },
  {
    key: "orbit", title: "조용한 궤도", studio: "페일 도트", people: 1,
    genre: "우주 퍼즐", edition: "체험판", version: "0.2.2", engine: "Unity",
    intro: "달의 뒤편에 남겨진 안테나를 한 대씩 돌려 지구까지 이어지는 신호를 복원하세요.",
    team: "빛과 그림자만으로 규칙을 전하는 퍼즐을 연구하는 1인 스튜디오입니다.",
    log: { date: "12.08", tag: "레벨 디자인", title: "접시 안테나의 그림자를 다시 그렸습니다",
      body: "달 표면의 그림자에 안테나 각도가 드러나도록 퍼즐 방 세 곳의 조명을 다시 배치했습니다. 같은 자리에서 회전 전후의 방향을 구분하기 쉬워졌습니다." },
  },
];
export const works = [featured, ...recent];
export const openings = works.filter(work => work.job);
export const threads = [
  { topic: "피드백", title: "첫 5분, 힌트 없이 등대까지 가실 수 있나요?", by: featured, count: 18, text: "주파수를 바꾸는 첫 장면에 설명을 줄였어요. 어디에서 다이얼을 돌려야겠다고 느꼈는지 궁금합니다." },
  { topic: "개발 질문", title: "도트 캐릭터의 걷기 모션, 보통 몇 프레임 쓰세요?", by: recent[1]!, count: 12, text: "우체부 가방을 자연스럽게 움직이려면 여섯 장으로 충분할까요? 네 장으로 하니 가방이 너무 튀네요." },
  { topic: "자유", title: "이번 주말에 같이 짧은 게임잼 하실 분", by: recent[0]!, count: 9, text: "토요일 오후부터 일요일 저녁까지 소리 하나를 주제로 작은 게임을 만들어 봐요. 혼자 만들어도 좋습니다." },
  { topic: "자료 공유", title: "달 표면을 그릴 때 참고한 공개 사진들", by: recent[2]!, count: 7, text: "분화구 가장자리와 안쪽의 명암을 비교하며 색을 골랐습니다. 태양이 낮게 떠 있을 때 사진이 가장 도움이 됐어요." },
  { topic: "개발 질문", title: "웹 빌드에서 오디오 시작 시점을 맞추는 방법", by: recent[0]!, count: 5, text: "첫 입력 뒤에 음악이 시작되도록 바꿨는데 기기마다 박자가 달라집니다. 리듬 게임에서 어떻게 맞추시나요?" },
  { topic: "피드백", title: "작은 화면에서도 우편함이 잘 보이나요?", by: recent[1]!, count: 4, text: "밤에만 보이는 반딧불을 추가했어요. 휴대폰에서 불빛을 따라 편지를 전할 수 있는지 궁금합니다." },
];
export type Detail = { type: "game" | "studio" | "job" | "log"; work: Work }
  | { type: "thread"; thread: typeof threads[number] } | { type: "search" };
export type Open = (detail: Detail) => void;
