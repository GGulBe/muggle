-- 발표 시연용 파티 SHOW01. Supabase SQL Editor에서 실행. 다시 실행하면 처음 상태로 초기화(리허설용)
-- 흐름: 더미 3명은 입력 완료 → 발표자가 핀·날짜 입력 후 완료 → 추천 → 투표 → 확정
-- 더미 3명은 투표 완료로 미리 표시해 둬서, 발표자가 투표를 마치면 바로 확정된다
--   (발표자 표만 집계됨. 여러 곳에 투표하면 동점이라 룰렛이 돈다)
-- 발표자 닉네임이 바뀌면 아래 '정민혁'만 고치면 된다

-- 더미 이름을 시연용으로
update public.profiles set nickname = v.name
from (values ('00000000-0000-0000-0000-000000000001'::uuid, '김민지'),
             ('00000000-0000-0000-0000-000000000002'::uuid, '이서준'),
             ('00000000-0000-0000-0000-000000000003'::uuid, '박하은')) v(id, name)
where profiles.id = v.id;

delete from public.parties where code = 'SHOW01';   -- 멤버·날짜·후보·투표는 cascade로 같이 지워짐

with me as (select id from public.profiles where nickname = '정민혁'),
party as (
  insert into public.parties (code, host_id, fixed_mode) select 'SHOW01', id, 'none' from me
  returning id
)
insert into public.party_members (party_id, user_id, lat, lng, has_car, input_done, vote_done)
select party.id, m.user_id, m.lat, m.lng, m.has_car, m.done, m.done
from party cross join (
  select id, null::float8, null::float8, false, false from me
  union all values
  ('00000000-0000-0000-0000-000000000001'::uuid, 37.6540, 127.0560, false, true),  -- 노원
  ('00000000-0000-0000-0000-000000000002'::uuid, 37.4840, 126.9300, false, true),  -- 신림
  ('00000000-0000-0000-0000-000000000003'::uuid, 37.4900, 126.7250, true,  true)   -- 부평, 자차
) m(user_id, lat, lng, has_car, done);

-- 더미 3명: 12/12(토)·12/13(일) 점심·저녁 가능 (이서준은 저녁만)
insert into public.availabilities (party_id, user_id, day, slot)
select p.id, u, d::date, s
from public.parties p
cross join unnest(array['00000000-0000-0000-0000-000000000001', '00000000-0000-0000-0000-000000000002',
                        '00000000-0000-0000-0000-000000000003']::uuid[]) u
cross join unnest(array['2026-12-12', '2026-12-13']) d
cross join unnest(array['lunch', 'dinner']) s
where p.code = 'SHOW01' and not (u = '00000000-0000-0000-0000-000000000002' and s = 'lunch');

-- 확인: 멤버 4명, 3명 입력 완료
select pr.nickname, m.input_done, m.vote_done
from public.party_members m join public.parties p on p.id = m.party_id
join public.profiles pr on pr.id = m.user_id
where p.code = 'SHOW01';
