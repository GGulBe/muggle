-- 안드로이드(Java) 앱은 추천을 서버 함수(recommend Edge Function) 대신 앱 안에서 계산한다.
-- 앱이 직접 읽을 수 없는 입력(다른 멤버의 출발지·취향)은 아래 함수가 필요한 만큼만 모아 주고,
-- 계산한 후보는 save_candidates()로만 저장한다. Edge Function은 Expo 앱을 위해 그대로 둔다.

-- 추천 계산 입력: 전원 입력 완료 후, 멤버에게만.
-- 취향은 누가 골랐는지 빼고 (종류, 대상)별 사람 수만 돌려준다. 멤버 좌표도 누구 것인지 없이 준다
create function public.recommend_inputs(p uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_party public.parties;
begin
  if not public.is_member(p) then raise exception 'not a member'; end if;
  select * into v_party from public.parties where id = p;
  if v_party.status <> 'gathering' or v_party.final_slot is null
     or (select count(*) from public.party_members where party_id = p) < 2
     or exists (select 1 from public.party_members where party_id = p and not input_done) then
    raise exception 'not everyone has finished input';
  end if;

  return jsonb_build_object(
    'round', v_party.round,
    'final_slot', v_party.final_slot,
    'fixed_station_id', case when v_party.fixed_mode = 'region' then v_party.fixed_station_id end,
    'fixed_radius_km', v_party.fixed_radius_km,
    'members', (
      select coalesce(jsonb_agg(jsonb_build_object('lat', m.lat, 'lng', m.lng, 'has_car', m.has_car)), '[]'::jsonb)
      from public.party_members m where m.party_id = p),
    'prefs', (
      select coalesce(jsonb_agg(jsonb_build_object('kind', t.kind, 'target_type', t.target_type, 'target', t.target, 'n', t.n)), '[]'::jsonb)
      from (
        select f.kind, f.target_type, f.target, count(*)::int n from public.preferences f
        where f.user_id in (select user_id from public.party_members where party_id = p)
        group by f.kind, f.target_type, f.target) t));
end $$;

-- 앱이 계산한 후보(최대 5곳)를 저장하고 투표 단계로 넘긴다.
-- 두 명이 동시에 저장해도 파티 행을 잠그므로 한 번만 넘어간다 (늦게 온 쪽은 'voting'만 돌려받음)
create function public.save_candidates(p uuid, p_rows jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  v_party public.parties;
begin
  if not public.is_member(p) then raise exception 'not a member'; end if;
  select * into v_party from public.parties where id = p for update;
  if v_party.status = 'voting' then return 'voting'; end if;
  if v_party.status <> 'gathering' or v_party.final_slot is null
     or exists (select 1 from public.party_members where party_id = p and not input_done) then
    raise exception 'not everyone has finished input';
  end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) not between 1 and 5 then
    raise exception 'no places match';
  end if;

  insert into public.candidates (party_id, round, place_id, score, max_min, avg_min)
    select p, v_party.round, (r->>'place_id')::int, (r->>'score')::real, (r->>'max_min')::real, (r->>'avg_min')::real
    from jsonb_array_elements(p_rows) r
  on conflict (party_id, round, place_id) do update
    set score = excluded.score, max_min = excluded.max_min, avg_min = excluded.avg_min;
  update public.parties set status = 'voting' where id = p;
  return 'voting';
end $$;

revoke execute on function public.recommend_inputs(uuid), public.save_candidates(uuid, jsonb) from public, anon;
grant execute on function public.recommend_inputs(uuid), public.save_candidates(uuid, jsonb) to authenticated;
