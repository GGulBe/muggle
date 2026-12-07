"""실제 역·노선·가게 데이터를 만들어 supabase/real_data.sql로 쓴다. 결과 SQL은 Supabase SQL Editor에서 실행.

실행: python3 scripts/import_real_data.py   (.env.local의 KAKAO_REST_KEY 필요)

- 역간 소요시간: 서울교통공사 역간거리 및 소요시간 (서울 열린데이터광장 OA-12034, 1~8호선, 공공누리 1유형)
- 그 밖의 노선(1호선 코레일 구간, 신분당선 등)은 아래 EXTRA에 역 순서만 적고, 시간은 좌표 거리로 추정
- 역 좌표, 가게: 카카오 로컬 API. 카카오 데이터는 공개 저장소에 올리지 않는다 (real_data.sql은 .gitignore)

역은 이름이 같으면 한 개로 합친다 (환승 시간은 반영하지 않음).
"""
import csv
import io
import json
import math
import os
import random
import sys
import time
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "supabase", "real_data.sql")
CSV_URL = "https://datafile.seoul.go.kr/bigfile/iot/inf/nio_download.do?&useCache=false"

# 공식 자료에 없는 노선: 역 순서만 (시간은 좌표로 추정). 카카오 검색에서 노선을 구분할 이름도 같이
EXTRA = [
    ("1호선", ["서울역", "남영", "용산", "노량진", "대방", "신길", "영등포", "신도림", "구로", "가산디지털단지", "독산",
              "금천구청", "석수", "관악", "안양", "명학", "금정", "군포", "당정", "의왕", "성균관대", "화서", "수원"]),
    ("1호선", ["구로", "구일", "개봉", "오류동", "온수", "역곡", "소사", "부천", "중동", "송내", "부개", "부평"]),
    ("1호선", ["청량리", "회기", "외대앞", "신이문", "석계"]),
    ("신분당선", ["강남", "양재", "양재시민의숲", "청계산입구", "판교"]),
    ("경강선", ["판교", "이매"]),
    ("수인분당선", ["수서", "복정", "가천대", "태평", "모란", "야탑", "이매", "서현"]),
    ("3호선", ["지축", "삼송", "원흥", "원당", "화정", "대곡", "백석", "마두", "정발산"]),
    ("인천1호선", ["부평", "동수", "부평삼거리", "간석오거리", "인천시청"]),
]
# 공식 자료에서 지선이 시작되는 역 (호선, 지선 첫 역) → 갈라지는 역
BRANCH = {(2, "용답"): "성수", (2, "도림천"): "신도림", (5, "둔촌동"): "강동"}

# 약속 명소 30곳: 기존 id 유지 (취향의 '동네' 값이 이 id를 가리킨다)
HOTSPOTS = {
    "강남": "gangnam", "홍대입구": "hongik", "성수": "seongsu", "잠실": "jamsil", "종로3가": "jongno3",
    "건대입구": "konkuk", "사당": "sadang", "판교": "pangyo", "수원": "suwon", "부평": "bupyeong",
    "신촌": "sinchon", "합정": "hapjeong", "이태원": "itaewon", "명동": "myeongdong", "서울역": "seoul",
    "여의도": "yeouido", "영등포": "yeongdeungpo", "신림": "sillim", "노원": "nowon", "수유": "suyu",
    "왕십리": "wangsimni", "천호": "cheonho", "교대": "gyodae", "선릉": "seolleung", "삼성": "samseong",
    "혜화": "hyehwa", "고속터미널": "express", "인천시청": "incheoncity", "정발산": "jeongbalsan", "서현": "seohyeon",
}

CATEGORIES = ["한식", "중식", "일식", "양식", "고기", "분식", "카페", "술집"]
PER_CATEGORY = 6      # 명소 역마다 종류별 가게 수
RADIUS_M = 700        # 역에서 이 거리 안
MEALS = {"카페": "{breakfast,lunch,dinner}", "분식": "{breakfast,lunch,dinner}", "술집": "{dinner}"}

# 더미 후기 (시연용 더미 사용자 3명)
DUMMY_USERS = ["00000000-0000-0000-0000-000000000001", "00000000-0000-0000-0000-000000000002",
               "00000000-0000-0000-0000-000000000003"]
# 더미 후기의 '먹은 메뉴': 카카오 세부 업종(category_name)과 가게 이름으로 고른다. 위에서부터 먼저 맞는 규칙
MENU_RULES = [
    ("엽기떡볶이", ["엽기떡볶이", "주먹김밥", "계란찜"]),
    ("청년다방", ["차돌떡볶이", "통큰오짱", "버터갈릭감자튀김"]),
    ("틈새라면", ["빨계떡", "치즈라면", "공기밥"]),
    ("떡볶이", ["떡볶이", "튀김", "순대", "어묵"]),
    ("김밥", ["김밥", "라면", "떡볶이"]),
    ("실내포장마차", ["계란말이", "오돌뼈", "어묵탕"]),
    ("오뎅", ["모둠오뎅", "정종", "유부주머니"]),
    ("일본식주점", ["꼬치구이", "가라아게", "하이볼"]),
    ("호프", ["치킨", "생맥주", "감자튀김", "골뱅이무침"]),
    ("술집", ["모둠안주", "하이볼", "생맥주"]),
    ("멕시칸", ["부리또", "타코", "나초"]),
    ("프라임립", ["프라임립", "매쉬드포테이토", "시저샐러드"]),
    ("스테이크", ["스테이크", "매쉬드포테이토", "샐러드"]),
    ("피자", ["피자", "파스타", "샐러드"]),
    ("이탈리안", ["파스타", "리조또", "피자"]),
    ("햄버거", ["버거", "감자튀김", "밀크쉐이크"]),
    ("양식", ["파스타", "샐러드", "스테이크"]),
    ("참치", ["참치회", "참치뱃살", "마끼"]),
    ("초밥", ["초밥", "우동", "롤"]),
    ("카츠", ["돈까스", "냉모밀", "우동"]),
    ("우동", ["우동", "유부초밥", "돈까스"]),
    ("돈까스", ["돈까스", "냉모밀", "우동"]),
    ("오코노미야키", ["오코노미야키", "야키소바"]),
    ("일식", ["규동", "연어덮밥", "우동"]),
    ("훠궈", ["훠궈", "꿔바로우"]),
    ("바오", ["샤오롱바오", "딤섬", "새우볶음밥"]),
    ("짬뽕", ["짬뽕", "탕수육", "짜장면"]),
    ("퓨전중식", ["마라샹궈", "꿔바로우", "볶음밥"]),
    ("중식", ["짜장면", "짬뽕", "탕수육", "깐풍기"]),
    ("스타벅스", ["아메리카노", "콜드브루", "자바칩프라푸치노"]),
    ("폴바셋", ["룽고", "카페라떼", "소프트아이스크림"]),
    ("이디야", ["아메리카노", "토피넛라떼"]),
    ("샌드위치", ["샌드위치", "아메리카노"]),
    ("카페", ["아메리카노", "카페라떼", "디저트"]),
    ("칼국수", ["칼국수", "만두"]),
    ("국밥", ["국밥", "수육"]),
    ("곱창", ["소곱창", "막창", "볶음밥"]),
    ("갈비찜", ["매운갈비찜", "볶음밥"]),
    ("갈비", ["갈비", "냉면", "된장찌개"]),
    ("족발", ["족발", "보쌈", "막국수"]),
    ("삼계탕", ["삼계탕", "닭죽"]),
    ("닭요리", ["전기구이통닭", "삼계탕"]),
    ("오리", ["오리주물럭", "오리훈제"]),
    ("삼겹살", ["삼겹살", "목살", "김치찌개"]),
    ("육류", ["모둠고기", "된장찌개", "냉면"]),
    ("막회", ["막회", "물회"]),
    ("어시장", ["모둠회", "매운탕"]),
    ("회", ["모둠회", "물회", "매운탕"]),
    ("전복", ["전복죽", "전복구이"]),
    ("쭈낙", ["쭈꾸미볶음", "낙지볶음"]),
    ("해물", ["해물찜", "생선구이"]),
    ("분식", ["떡볶이", "김밥", "라면"]),
    ("한식", ["정식", "제육볶음", "된장찌개"]),
]


# 가게 이름으로 먼저 보는 규칙 (업종보다 구체적). 나머지는 업종으로만 본다 ('교양식사'가 양식이 되지 않게)
NAME_KEYS = {"엽기떡볶이", "청년다방", "틈새라면", "김밥", "오뎅", "프라임립", "오코노미야키", "훠궈", "바오", "짬뽕",
             "샌드위치", "갈비찜", "갈비", "막회", "어시장", "쭈낙", "카츠", "우동"}


def menus_for(kakao_category, name):
    for key, menus in MENU_RULES:
        if key in NAME_KEYS and key in name:
            return menus
    for key, menus in MENU_RULES:
        if key in kakao_category:
            return menus
    return ["대표 메뉴"]


BODIES = ["다음에 또 올게요", "양이 넉넉했어요", "모이기 좋은 자리였어요", "조금 기다렸지만 괜찮았어요",
          "분위기가 편했어요", "가격이 괜찮았어요", None, None]


def env(key):
    for line in open(os.path.join(ROOT, ".env.local"), encoding="utf-8"):
        if line.startswith(key + "="):
            return line.split("=", 1)[1].strip()
    sys.exit(f".env.local에 {key}가 없어요")


KAKAO = env("KAKAO_REST_KEY")


def kakao(path, **params):
    url = "https://dapi.kakao.com/v2/local/" + path + "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(url, headers={"Authorization": "KakaoAK " + KAKAO})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=10) as r:
                return json.load(r)["documents"]
        except Exception as e:  # 일시 오류는 잠깐 쉬고 다시
            if attempt == 2:
                raise
            time.sleep(1 + attempt)


def km(a, b):
    r = math.pi / 180
    h = math.sin((b[0] - a[0]) * r / 2) ** 2 + math.cos(a[0] * r) * math.cos(b[0] * r) * math.sin((b[1] - a[1]) * r / 2) ** 2
    return 12742 * math.asin(math.sqrt(h))


def clean(name):  # "총신대입구(이수)" → "총신대입구"
    return name.split("(")[0].strip()


def official_lines():
    """공식 CSV → [(호선 이름, [(역, 이전 역과의 분)])], 지선은 따로 끊는다"""
    body = urllib.parse.urlencode({"infId": "OA-12034", "seqNo": "", "seq": "9", "infSeq": "1"}).encode()
    raw = urllib.request.urlopen(urllib.request.Request(CSV_URL, data=body), timeout=30).read()
    rows = list(csv.reader(io.StringIO(raw.decode("cp949"))))[1:]
    lines, cur, cur_line = [], None, None
    for _, line, name, t, *_ in rows:
        line, name = int(line), clean(name)
        m, s = (int(x) for x in t.split(":"))
        minutes = m + s / 60
        if line != cur_line or minutes == 0:
            cur = (f"{line}호선", [(name, 0)])
            lines.append(cur)
            cur_line = line
        elif (line, name) in BRANCH:  # 지선: 갈라지는 역에서 새로 시작
            cur = (f"{line}호선", [(BRANCH[(line, name)], 0), (name, minutes)])
            lines.append(cur)
        else:
            cur[1].append((name, minutes))
    return lines


def locate(name, line_label):
    """역 좌표 (카카오 지하철역 검색). 같은 이름의 다른 지역 역을 피하려고 노선 이름으로 거른다"""
    q = name if name.endswith("역") else name + "역"
    docs = kakao("search/keyword.json", query=q, category_group_code="SW8", size=15)
    exact = [d for d in docs if d["place_name"].split(" ")[0] == q]
    pick = [d for d in exact if line_label.replace("호선", "") in d["place_name"]] or exact
    if not pick:
        return None
    return float(pick[0]["y"]), float(pick[0]["x"])


def category_of(doc, wanted):
    c = doc["category_name"]
    if doc.get("category_group_code") == "CE7" or "카페" in c:
        return "카페"
    for key, cat in [("술집", "술집"), ("육류", "고기"), ("고기", "고기"), ("분식", "분식"), ("중식", "중식"),
                     ("일식", "일식"), ("양식", "양식"), ("한식", "한식")]:
        if key in c:
            return cat
    return None


def q(s):
    return "null" if s is None else "'" + str(s).replace("'", "''") + "'"


def main():
    random.seed(1206)  # 매번 같은 더미 후기
    # 1) 노선 (공식 + 추가)
    lines = [(label, seq) for label, seq in official_lines()]
    lines += [(label, [(n, None) for n in names]) for label, names in EXTRA]

    # 2) 역 좌표
    coords, line_of = {}, {}
    for label, seq in lines:
        for name, _ in seq:
            line_of.setdefault(name, [])
            if label not in line_of[name]:
                line_of[name].append(label)
    missing = []
    for i, name in enumerate(sorted(line_of)):
        c = None
        for label in line_of[name]:
            c = locate(name, label)
            if c:
                break
        if c:
            coords[name] = c
        else:
            missing.append(name)
        if i % 50 == 0:
            print(f"역 좌표 {i}/{len(line_of)}", file=sys.stderr)
    if missing:
        print("좌표를 못 찾은 역 (노선에서 건너뜀):", missing, file=sys.stderr)

    # 3) 역 사이 간선 (공식 시간, 없으면 거리 × 1.2분/km + 0.5분)
    edges = {}
    for label, seq in lines:
        prev = None
        for name, minutes in seq:
            if name not in coords:
                prev = None
                continue
            if prev and prev != name:
                m = minutes if minutes else round(km(coords[prev], coords[name]) * 1.2 + 0.5, 1)
                key = tuple(sorted((prev, name)))
                edges[key] = min(edges.get(key, 99), max(m, 1))
            prev = name

    sid = lambda name: HOTSPOTS.get(name, name)  # noqa: E731  명소는 기존 id, 나머지는 역 이름

    # 4) 명소 역 주변 실제 가게
    places = {}
    for h, (name, hid) in enumerate(HOTSPOTS.items()):
        y, x = coords[name]
        for cat in CATEGORIES:
            group = "CE7" if cat == "카페" else "FD6"
            docs = kakao("search/keyword.json", query=f"{name}역 {cat}", category_group_code=group,
                         x=x, y=y, radius=RADIUS_M, size=15)
            n = 0
            for d in docs:
                if d["id"] in places or category_of(d, cat) != cat:
                    continue
                places[d["id"]] = dict(name=d["place_name"], category=cat, station=hid, lat=float(d["y"]),
                                       lng=float(d["x"]), url=d["place_url"],
                                       kakao_category=d["category_name"])
                n += 1
                if n == PER_CATEGORY:
                    break
        print(f"가게 {h + 1}/30 {name}: 누적 {len(places)}", file=sys.stderr)

    # 5) SQL
    out = []
    w = out.append
    w("-- 실제 역·노선·가게 데이터 (scripts/import_real_data.py가 생성). Supabase SQL Editor에서 실행")
    w("-- 실행 뒤 supabase/demo.sql을 다시 실행해 시연 파티 SHOW01을 만든다")
    w("begin;")
    w("")
    w("-- 1) 데모 정리: 내 테스트 파티(SHOW01 포함, demo.sql이 다시 만듦)와 더미 가게를 쓰는 파티")
    w("delete from public.parties p where p.host_id = (select id from public.profiles where nickname = '정민혁')")
    w("  or p.fixed_place_id is not null or p.final_place_id is not null")
    w("  or exists (select 1 from public.candidates c where c.party_id = p.id);")
    w("delete from public.reviews where place_id in (select id from public.places where is_dummy);")
    w("delete from public.places where is_dummy;")
    w("delete from public.station_edges;")
    w("")
    w("-- 2) 가게 카카오맵 링크")
    w("alter table public.places add column if not exists kakao_url text;")
    w("")
    w(f"-- 3) 역 {len(coords)}곳 (명소 30곳은 기존 id 유지)")
    w("insert into public.stations (id, name, line, lat, lng, is_hotspot) values")
    w(",\n".join(f"  ({q(sid(n))}, {q(n)}, {q(','.join(line_of[n]))}, {c[0]:.6f}, {c[1]:.6f}, {'true' if n in HOTSPOTS else 'false'})"
                 for n, c in sorted(coords.items())))
    w("on conflict (id) do update set name = excluded.name, line = excluded.line, lat = excluded.lat,")
    w("  lng = excluded.lng, is_hotspot = excluded.is_hotspot;")
    w("")
    w(f"-- 4) 역 사이 {len(edges)}구간 (분)")
    w("insert into public.station_edges (from_id, to_id, minutes) values")
    w(",\n".join(f"  ({q(sid(a))}, {q(sid(b))}, {m:g})" for (a, b), m in sorted(edges.items())))
    w(";")
    w("")
    w(f"-- 5) 실제 가게 {len(places)}곳")
    w("insert into public.places (name, category, station_id, lat, lng, meal_types, is_dummy, kakao_url) values")
    w(",\n".join(f"  ({q(p['name'])}, {q(p['category'])}, {q(p['station'])}, {p['lat']:.6f}, {p['lng']:.6f}, "
                 f"'{MEALS.get(p['category'], '{lunch,dinner}')}', false, {q(p['url'])})" for p in places.values()))
    w(";")
    w("")
    w("-- 6) 시연용 더미 후기: 명소마다 4곳, 더미 사용자 1~3명")
    w("insert into public.reviews (place_id, user_id, rating, menu, body) values")
    rows = []
    by_station = {}
    for p in places.values():
        by_station.setdefault(p["station"], []).append(p)
    for st, ps in by_station.items():
        for p in random.sample(ps, min(4, len(ps))):
            for u in random.sample(DUMMY_USERS, random.randint(1, 3)):
                choices = menus_for(p["kakao_category"], p["name"])
                menu = ", ".join(random.sample(choices, min(len(choices), random.randint(1, 2))))
                rows.append(f"  ((select id from public.places where kakao_url = {q(p['url'])}), '{u}', "
                            f"{random.choice([3, 4, 4, 5, 5])}, {q(menu)}, {q(random.choice(BODIES))})")
    w(",\n".join(rows) + ";")
    w("")
    w("commit;")
    w("")
    w("-- 확인")
    w("select (select count(*) from public.stations) 역, (select count(*) from public.station_edges) 구간,")
    w("  (select count(*) from public.places) 가게, (select count(*) from public.reviews) 후기;")
    open(OUT, "w", encoding="utf-8").write("\n".join(out) + "\n")
    print(f"완료: {OUT} (역 {len(coords)}, 구간 {len(edges)}, 가게 {len(places)}, 후기 {len(rows)})", file=sys.stderr)


if __name__ == "__main__":
    main()
