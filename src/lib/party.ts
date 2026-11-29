import * as Linking from 'expo-linking';

export type Slot = 'breakfast' | 'lunch' | 'dinner';

export type Party = {
  id: string;
  code: string;
  host_id: string;
  status: 'gathering' | 'voting' | 'closed';
  created_at: string;
};

// 파티 화면에서 쓰는 상세 정보 (고정 모드·확정 결과 포함)
export type PartyDetail = Party & {
  round: number;
  fixed_mode: 'none' | 'region' | 'place';
  fixed_radius_km: number;
  final_date: string | null;
  final_slot: Slot | null;
  final_place_id: number | null;
  fixed_station: { name: string } | null;
  fixed_place: { name: string } | null;
  final_place: { name: string; lat: number; lng: number; category: string; stations: { name: string } | null } | null;
};

export const PARTY_DETAIL_SELECT =
  'id, code, host_id, status, created_at, round, fixed_mode, fixed_radius_km, final_date, final_slot, final_place_id,' +
  ' fixed_station:stations!fixed_station_id(name), fixed_place:places!fixed_place_id(name),' +
  ' final_place:places!final_place_id(name, lat, lng, category, stations(name))';

export type Candidate = {
  place_id: number;
  score: number;
  max_min: number;
  avg_min: number;
  places: { name: string; category: string; stations: { name: string } | null } | null;
};

// 캘린더 등록용 시간대 (시작 시각, 길이 분)
export const SLOT_TIME: Record<Slot, [number, number, number]> = { breakfast: [9, 0, 90], lunch: [12, 0, 90], dinner: [18, 30, 120] };

// 입력에서 첫 이모지 하나만 꺼낸다 (기본 이모지, iOS·Android 공통). 글자·숫자·공백이면 null
// DB도 같은 규칙을 검사한다 (reactions.emoji check)
const EMOJI = /^(?:\p{Regional_Indicator}{2}|[#*0-9]\uFE0F?\u20E3|\p{Extended_Pictographic}(?:\p{Emoji_Modifier}|\uFE0F)?(?:\u200D\p{Extended_Pictographic}(?:\p{Emoji_Modifier}|\uFE0F)?)*)/u;
export const firstEmoji = (text: string): string | null => {
  const m = EMOJI.exec(text.trim());
  return m && !/[\p{L}\p{N}\s]/u.test(m[0]) ? m[0] : null;
};
export type Reaction = { place_id: number; emoji: string; user_id: string };

export const SLOTS: Slot[] = ['breakfast', 'lunch', 'dinner'];
export const SLOT_LABEL: Record<Slot, string> = { breakfast: '아침', lunch: '점심', dinner: '저녁' };

// 'YYYY-MM-DD' (기기 현지 날짜. toISOString은 UTC라 한국 새벽에 하루 밀린다)
export const localDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const WEEKDAY = ['일', '월', '화', '수', '목', '금', '토'];
// '2026-12-12' → '12/12(토)'
export const formatDay = (ymd: string) => {
  const [y, m, d] = ymd.split('-').map(Number);
  return `${m}/${d}(${WEEKDAY[new Date(y, m - 1, d).getDay()]})`;
};

export type Member = {
  user_id: string;
  lat: number | null;
  lng: number | null;
  has_car: boolean;
  input_done: boolean;
  vote_done: boolean;
  profiles: { nickname: string } | null;
};

export const STATUS_LABEL: Record<Party['status'], string> = {
  gathering: '입력 받는 중',
  voting: '투표 중',
  closed: '확정',
};

export const MAX_MEMBERS = 8;

// 초대 링크: 빌드 앱은 muggle://join/CODE, Expo Go는 exp://<IP>:<port>/--/join/CODE (같은 Wi-Fi에서만 열림)
export const inviteUrl = (code: string) => Linking.createURL(`join/${code}`);

// 카카오맵 페이지 (docs/map, GitHub Pages). JS 키는 카카오 디벨로퍼스에 등록한 도메인에서만 동작
export const mapPageUrl = (lat?: number | null, lng?: number | null) => {
  const q = new URLSearchParams({ key: process.env.EXPO_PUBLIC_KAKAO_JS_KEY ?? '' });
  if (lat != null && lng != null) {
    q.set('lat', String(lat));
    q.set('lng', String(lng));
  }
  return `https://ggulbe.github.io/muggle/map/?${q}`;
};

// 서버·기기 오류(대부분 영어)를 사용자 문구로. 모르는 오류는 원문을 로그에만 남긴다
const ERRORS: [string, string][] = [
  ['party not found', '코드에 맞는 파티가 없어요. 코드를 다시 확인해 주세요'],
  ['party is full', '이 파티는 이미 8명이 다 모였어요'],
  ['party already started', '이미 투표가 시작된 파티예요'],
  ['party is closed', '이미 약속이 정해진 파티예요'],
  ['pin and at least one', '출발지와 가능한 날짜를 하나 이상 정해야 완료할 수 있어요'],
  ['vote first', '먼저 한 곳에 투표해 주세요'],
  ['host cannot leave', '방장은 나갈 수 없어요. 대신 파티를 삭제할 수 있어요'],
  ['host only', '방장만 할 수 있어요'],
  ['not a member', '이 파티의 멤버가 아니에요'],
  ['no tie', '다시 돌릴 동점 후보가 없어요'],
  ['nothing to vote on', '투표할 후보가 없어요'],
  ['only after', '지금 단계에서는 할 수 없어요'],
  ['voting not finished', '아직 투표가 끝나지 않았어요'],
  ['login required', '다시 로그인해 주세요'],
  ['JWT', '다시 로그인해 주세요'],
  ['invalid token', '로그인을 다시 시도해 주세요'],
  ['duplicate key', '이미 저장돼 있어요'],
  ['row-level security', '이 작업을 할 권한이 없어요'],
  ['permission denied', '이 작업을 할 권한이 없어요'],
  ['check constraint', '입력한 내용을 다시 확인해 주세요'],
  ['Network request failed', '인터넷 연결을 확인해 주세요'],
  ['Failed to fetch', '인터넷 연결을 확인해 주세요'],
  ['timeout', '연결이 느려요. 잠시 후 다시 해 주세요'],
];
export function friendlyError(e: unknown): string {
  const raw = e && typeof e === 'object' && 'message' in e ? String(e.message) : String(e);
  const hit = ERRORS.find(([k]) => raw.toLowerCase().includes(k.toLowerCase()));
  if (hit) return hit[1];
  console.warn('[error]', raw);
  return '문제가 생겼어요. 잠시 후 다시 해 주세요';
}
