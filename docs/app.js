// Ploom Mobile Booth Official — 보고용 데일리 리포트 자료를 화면에서 집계
(() => {
  const $ = id => document.getElementById(id);
  const WD = ['월', '화', '수', '목', '금', '토', '일'];
  const r1 = v => Math.round(v * 10) / 10, r2 = v => Math.round(v * 100) / 100;
  const sum = (a, f) => a.reduce((s, r) => s + (+f(r) || 0), 0);
  const uniq = (a, f) => new Set(a.map(f)).size;
  const group = (a, kf) => { const m = new Map(); a.forEach(r => { const k = kf(r); let g = m.get(k); if (!g) m.set(k, g = []); g.push(r); }); return m; };
  const pct = (a, b) => b ? r1(a / b * 100) : null, chg = (a, b) => b ? r1((a - b) / b * 100) : null;
  const wday = d => WD[(new Date(d + 'T00:00:00Z').getUTCDay() + 6) % 7];
  const weekStart = d => { const t = new Date(d + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() - (t.getUTCDay() + 6) % 7); return t.toISOString().slice(0, 10); };
  const mlabel = m => parseInt(m.slice(5, 7)) + '월';
  const decode = j => { const cols = j.cols, dict = j.dict || {}; return j.rows.map(a => { const o = {}; cols.forEach((c, i) => { let v = a[i]; if (dict[c] && v != null) v = dict[c][v]; o[c] = v; }); return o; }); };
  const D = { daily: [], sales: [], stores: [], cvs: [], feedback: [], sched: [], meta: null, funnel: [], ops: [] };
  const F = { year: '', month: '', brand: '', kind: '' };

  // ---------- 열지도 그리기, 표 정렬 ----------
  dash.draw('heat', el => {
    const d = dash.data(el.dataset.source); el.replaceChildren(); if (d.status !== 'ok' || !d.data.length) return;
    const rows = d.data, R = el.dataset.row, C = el.dataset.col, V = el.dataset.value;
    const rk = [...new Set(rows.map(r => r[R]))], ck = [...new Set(rows.map(r => r[C]))].sort((a, b) => a - b);
    const max = Math.max(...rows.map(r => +r[V] || 0)) || 1;
    const t = document.createElement('table'); t.className = 'heat';
    const th = document.createElement('tr'); th.appendChild(document.createElement('th')); ck.forEach(c => { const x = document.createElement('th'); x.textContent = c + '시'; th.appendChild(x); }); t.appendChild(th);
    rk.forEach(rv => { const tr = document.createElement('tr'); const h = document.createElement('th'); h.textContent = rv + '요일'; tr.appendChild(h);
      ck.forEach(cv => { const r = rows.find(x => x[R] === rv && x[C] === cv); const v = r ? +r[V] : 0; const td = document.createElement('td'); const a = v / max; td.style.background = `rgba(30,58,110,${(0.06 + a * 0.9).toFixed(2)})`; td.style.color = a > 0.55 ? '#fff' : 'var(--color-fg)'; td.textContent = v ? (Number.isInteger(v) ? v : v.toFixed(1)) : ''; td.title = rv + '요일 ' + cv + '시: ' + v; tr.appendChild(td); });
      t.appendChild(tr); });
    el.appendChild(t);
  });
  const sortState = {};
  document.addEventListener('click', ev => {
    const th = ev.target.closest('.pl table[data-source] thead th[data-field]'); if (!th) return;
    const table = th.closest('table'), src = table.dataset.source, f = th.dataset.field;
    const d = dash.data(src); if (d.status !== 'ok') return;
    const key = src + '|' + f; const dir = sortState[key] === 'desc' ? 'asc' : 'desc'; Object.keys(sortState).forEach(k => { if (k.startsWith(src + '|')) delete sortState[k]; }); sortState[key] = dir;
    const rows = d.data.slice().sort((a, b) => { const x = a[f], y = b[f]; if (x == null) return 1; if (y == null) return -1; const n = (typeof x === 'number' && typeof y === 'number') ? x - y : String(x).localeCompare(String(y), 'ko'); return dir === 'asc' ? n : -n; });
    dash.set(src, rows); table.querySelectorAll('thead th').forEach(x => x.classList.remove('asc', 'desc')); th.classList.add(dir); dash.render();
  });

  // ---------- 자료 읽기 ----------
  async function load() {
    const v = Date.now(), get = n => fetch('data/' + n + '.json?v=' + v).then(r => r.json());
    const [daily, sales, stores, cvs, feedback, sched, meta, funnel, ops, inv, panel, mpos, gift, devIn, sampling, solo, night, targets, supply, nightTargets] = await Promise.all([get('daily'), get('sales'), get('stores'), get('cvs'), get('feedback'), get('schedule'), get('meta'), get('funnel').catch(() => []), get('ops').catch(() => []), get('inventory').catch(() => []), get('panel').catch(() => []), get('mpos').catch(() => []), get('gift').catch(() => []), get('device_in').catch(() => []), get('sampling').catch(() => []), get('solo').catch(() => []), get('night').catch(() => []), get('targets').catch(() => ({})), get('supply').catch(() => []), get('night_targets').catch(() => ({}))]);
    D.funnel = funnel; D.ops = ops; D.inv = inv; D.panel = panel; D.mpos = mpos; D.gift = gift; D.deviceIn = devIn; D.sampling = sampling; D.solo = solo; D.night = night; D.targets = targets || {}; D.supply = supply; D.nightTargets = nightTargets || {};
    D.daily = daily; D.sales = decode(sales); D.stores = decode(stores); D.cvs = decode(cvs); D.feedback = feedback; D.sched = decode(sched); D.meta = meta;
    const addm = r => { r.월 = r.일자.slice(0, 7); r.연도 = r.일자.slice(0, 4); r.요일 = wday(r.일자); };
    D.daily.forEach(addm); D.sales.forEach(addm); D.stores.forEach(addm); D.cvs.forEach(addm); D.sched.forEach(addm);
    // 스케줄로 점포·일의 지역·신규 여부 보강
    const sk = new Map(); D.sched.forEach(r => { if (r.점포코드) sk.set(r.일자 + '|' + r.점포코드, r); });
    const codeInfo = new Map(); D.sched.forEach(r => { if (r.점포코드 && !codeInfo.has(r.점포코드)) codeInfo.set(r.점포코드, r); });
    const enrich = r => { const s = (r.점포코드 && (sk.get(r.일자 + '|' + r.점포코드) || codeInfo.get(r.점포코드))) || null; r.구 = s ? s.구 : null; r.시도 = s ? s.시도 : null; r.권역 = s ? s.권역 : null; r.지점 = s ? s.지점 : null; r.신규 = s ? (s.신규 || null) : null; };
    D.stores.forEach(enrich); D.sales.forEach(enrich);
    $('updated').textContent = meta.latest + ' 파일'; $('updated2').textContent = '마지막 파일 ' + meta.latest_file;
  }

  // ---------- 필터 ----------
  function buildBar() {
    const years = [...new Set(D.daily.map(r => r.연도))].sort().reverse();
    $('f-year').innerHTML = years.map(y => `<option value="${y}">${y}년${y === years[0] ? ' (올해)' : ''}</option>`).join('');
    F.year = years[0];
    const brands = [...new Set(D.sales.map(r => r.브랜드).filter(Boolean))].sort(); brands.forEach(b => { const o = document.createElement('option'); o.textContent = b; $('f-brand').appendChild(o); });
    const kinds = [...new Set(D.stores.map(r => r.구분).filter(Boolean))].sort(); kinds.forEach(b => { const o = document.createElement('option'); o.textContent = b; $('f-kind').appendChild(o); });
    fillMonths();
    ['f-year', 'f-month', 'f-brand', 'f-kind'].forEach(id => $(id).addEventListener('change', () => { F.year = $('f-year').value; if (id === 'f-year') { fillMonths(); F.month = ''; } else F.month = $('f-month').value; F.brand = $('f-brand').value; F.kind = $('f-kind').value; soloPanel(); nightPanel(); apply(); }));
    $('f-reset').addEventListener('click', () => { F.year = $('f-year').options[0].value; $('f-year').value = F.year; fillMonths(); F.month = ''; F.brand = ''; F.kind = ''; $('f-brand').value = ''; $('f-kind').value = ''; soloPanel(); nightPanel(); apply(); });
    $('store-q').addEventListener('input', () => { storeSearch(); dash.render(); });
  }
  function fillMonths() {
    const months = [...new Set(D.daily.filter(r => r.연도 === F.year).map(r => r.월))].sort();
    $('f-month').innerHTML = '<option value="">전체</option>' + months.map(m => `<option value="${m}">${mlabel(m)}</option>`).join('');
  }
  const matchYM = r => (!F.year || r.연도 === F.year) && (!F.month || r.월 === F.month);
  const matchBK = r => (!F.brand || r.브랜드 === F.brand) && (!F.kind || r.구분 === F.kind);
  const bkActive = () => !!(F.brand || F.kind);

  // ---------- 집계 ----------
  const storeStats = g => { const z = g.filter(r => +r.판매 === 0).length; return { 점포일: g.length, 판매: sum(g, r => r.판매), 점포일당: g.length ? r2(sum(g, r => r.판매) / g.length) : null, 미판매율: g.length ? r1(z / g.length * 100) : null }; };
  const rate = (g, f) => { const h = g.filter(r => f(r) != null); return h.length ? r1(h.filter(r => f(r) === 1).length / h.length * 100) : null; };

  function summary(S, ST, DY) {
    const 판매 = sum(S, r => r.수량), 일수 = uniq(S, r => r.일자), 방문자 = sum(DY, r => r.방문자);
    const st = storeStats(ST);
    const gift = DY.some(r => r.기프트카드 != null) ? sum(DY, r => r.기프트카드) : (S.some(r => r.기프트카드 != null) ? sum(S, r => r.기프트카드) : null);
    return { 판매, 일수, 방문자, 전환율: pct(판매, 방문자), 일평균: 일수 ? r1(판매 / 일수) : null, 점포일: st.점포일, 하루점포: 일수 ? r1(st.점포일 / 일수) : null, 점포일당: st.점포일당, 미판매율: st.미판매율,
      판매점포: uniq(S.filter(r => r.점포코드), r => r.점포코드), 진행점포: uniq(ST.filter(r => r.점포코드), r => r.점포코드),
      회원가입률: rate(S, r => r.회원가입), 카카오율: rate(S, r => r.카카오), 기프트카드: gift, 기프트카드대당: (gift != null && 판매) ? r2(gift / 판매) : null,
      복수구매: DY.some(r => r.복수구매 != null) ? sum(DY, r => r.복수구매) : null };
  }
  const share = (id, rows, key, kf, top) => { let a = [...group(rows.filter(r => kf(r)), kf)].map(([k, g]) => ({ [key]: k, 판매: sum(g, r => r.수량) })).sort((x, y) => y.판매 - x.판매); const t = sum(a, r => r.판매); if (top && a.length > top) a = a.slice(0, top - 1).concat([{ [key]: '기타', 판매: sum(a.slice(top - 1), r => r.판매) }]); a.forEach(r => r.비중 = pct(r.판매, t)); dash.set(id, a); return a; };

  let FR = null, MROWS = null;   // 고른 기간의 보고용 리포트 기준 요약·월별 행 (funnel 에서 Activation 대체용)
  function apply() {
    const S = D.sales.filter(r => matchYM(r) && matchBK(r)), ST = D.stores.filter(r => matchYM(r) && matchBK(r)), DY = D.daily.filter(matchYM);
    const o = summary(S, ST, DY); dash.set('ov', [o]);
    { const dsum = k => DY.some(r => r[k] != null) ? sum(DY, r => r[k]) : null, dbase = k => sum(DY.filter(r => r[k] != null), r => r.판매);   // 비율의 분모는 그 항목이 기록된 날의 판매만
      const 판매 = sum(DY, r => r.판매), 방문자 = sum(DY, r => r.방문자), 회원 = dsum('회원가입'), 카카오 = dsum('카카오'), 개인 = dsum('개인정보'), 복수 = dsum('복수구매'), 기프트 = dsum('기프트카드');
      FR = { 방문자, 판매, 전환율: pct(판매, 방문자), 회원가입: 회원, 회원가입률: 회원 != null ? pct(회원, dbase('회원가입')) : null, 카카오, 카카오율: 카카오 != null ? pct(카카오, dbase('카카오')) : null, 일수: DY.length };
      dash.set('fr', [{ 방문자, 판매, 전환율: pct(판매, 방문자), 회원가입: 회원, 회원가입률: 회원 != null ? pct(회원, dbase('회원가입')) : null, 카카오, 카카오율: 카카오 != null ? pct(카카오, dbase('카카오')) : null, 개인정보: 개인, 개인정보율: 개인 != null ? pct(개인, dbase('개인정보')) : null, 복수구매: 복수, 기프트카드: 기프트, 일수: DY.length }]);
      const ft = $('fr-title'); if (ft) ft.textContent = (F.month ? mlabel(F.month) : F.year + '년 누적') + (DY.length ? ' ' + DY.map(r => r.일자).sort()[0].slice(5).replace('-', '/') + '~' + DY.map(r => r.일자).sort().pop().slice(5).replace('-', '/') : ''); }
    document.querySelectorAll('.card.nofilter').forEach(c => c.classList.remove('nofilter'));
    // 머리말
    const ym = F.month ? mlabel(F.month) : (F.year + '년 누적'); $('ov-title').textContent = ym;
    const days = DY.map(r => r.일자).sort(); $('ov-sub').textContent = days.length ? days[0].slice(5).replace('-', '/') + ' ~ ' + days[days.length - 1].slice(5).replace('-', '/') + ' · 보고용 리포트 ' + (D.meta.latest || '') + ' 파일까지' : '자료 없음';
    renderChips();
    share('ov_route', S, '경로', r => r.경로); share('ov_brand', S, '브랜드', r => r.브랜드); share('ov_color', S, '색상', r => r.색상, 6);
    // 월별
    const months = [...new Set(DY.map(r => r.월).concat(S.map(r => r.월)))].sort();
    const SC = D.sched.filter(r => matchYM(r) && r.팀);
    const teamStat = g => { const days = group(g, r => r.일자); return { 팀수: uniq(g, r => r.팀), 하루팀수: days.size ? r1([...days.values()].reduce((a, x) => a + uniq(x, r => r.팀), 0) / days.size) : null }; };
    const mrows = months.map(m => { const s = summary(S.filter(r => r.월 === m), ST.filter(r => r.월 === m), DY.filter(r => r.월 === m)); return Object.assign({ 월: mlabel(m), 월키: m }, s, teamStat(SC.filter(r => r.월 === m))); });
    Object.assign(o, teamStat(SC)); dash.set('ov', [o]);
    dash.set('m_month', mrows); MROWS = mrows;
    // 포스트 리포트 지표 (월별): 운영 기간·목표·달성률·경로별·점포 유형별·팀일당·판매 건수
    const prows = months.map(m => { const s = S.filter(r => r.월 === m), st = ST.filter(r => r.월 === m), dy = DY.filter(r => r.월 === m), mr = mrows.find(x => x.월키 === m) || {};
      const ds = [...new Set(dy.map(r => r.일자).concat(s.map(r => r.일자)))].sort(); const 일수 = ds.length, 판매 = sum(s, r => r.수량), 목표 = D.targets[m] || null;
      const cvs = sum(s.filter(r => /CVS|쿠폰/.test(r.경로 || '')), r => r.수량), mpos = sum(s.filter(r => /MPOS/.test(r.경로 || '')), r => r.수량);
      const smk = sum(s.filter(r => /흡연/.test(r.구분 || '')), r => r.수량), shop = sum(s.filter(r => r.구분 && !/흡연/.test(r.구분)), r => r.수량);
      const 팀일 = mr.하루팀수 && 일수 ? Math.round(mr.하루팀수 * 일수) : null; const x = storeStats(st);
      return { 월: mlabel(m), 기간: ds.length ? ds[0].slice(5).replace('-', '/') + '~' + ds[ds.length - 1].slice(5).replace('-', '/') : '', 일수, 팀수: mr.팀수, 팀일, 점포일: x.점포일, 목표, 판매, 달성률: 목표 ? pct(판매, 목표) : null, 일평균: 일수 ? r1(판매 / 일수) : null, 일목표: 목표 && 일수 ? r1(목표 / 일수) : null,
        점포일당: x.점포일당, 팀일당: 팀일 ? r2(판매 / 팀일) : null, 판매점포비율: x.점포일 ? r1(100 - x.미판매율) : null, 판매점포일: x.점포일 - st.filter(r => +r.판매 === 0).length, 미판매점포일: st.filter(r => +r.판매 === 0).length,
        MPOS: mpos, MPOS비중: pct(mpos, 판매), MPOS일평균: 일수 ? r1(mpos / 일수) : null, CVS: cvs, CVS비중: pct(cvs, 판매), CVS일평균: 일수 ? r1(cvs / 일수) : null, 흡연구역: smk, 흡연구역비중: pct(smk, 판매), 점포: shop, 점포비중: pct(shop, 판매),
        건수: s.length, 방문자: mr.방문자, 전환율: mr.전환율, 회원가입률: mr.회원가입률, 카카오율: mr.카카오율, 기프트카드: mr.기프트카드 }; });
    dash.set('p_month', prows);
    // 일별 (한눈에 보기: 월 필터가 없으면 가장 최근 달)
    const lastM = F.month || months[months.length - 1];
    const drows = [...new Set(DY.map(r => r.일자).concat(S.map(r => r.일자)))].sort().map(d => { const s = S.filter(r => r.일자 === d), st = ST.filter(r => r.일자 === d), dy = DY.filter(r => r.일자 === d); const x = storeStats(st);
      const tg = D.targets[d.slice(0, 7)], dn = tg ? [...new Set(DY.filter(r => r.월 === d.slice(0, 7)).map(r => r.일자))].length : 0, dtg = tg && dn ? r1(tg / dn) : null;
      return { 일자: d, 요일: wday(d), 판매: sum(s, r => r.수량), 일목표: dtg, 목표달성: dtg ? pct(sum(s, r => r.수량), dtg) : null, 방문자: sum(dy, r => r.방문자) || null, 전환율: pct(sum(s, r => r.수량), sum(dy, r => r.방문자)), 점포일: x.점포일, 점포일당: x.점포일당, 미판매: st.filter(r => +r.판매 === 0).length, 회원가입: dy.some(r => r.회원가입 != null) ? sum(dy, r => r.회원가입) : s.filter(r => r.회원가입 === 1).length || null, 카카오: dy.some(r => r.카카오 != null) ? sum(dy, r => r.카카오) : s.filter(r => r.카카오 === 1).length || null, 기프트카드: dy.some(r => r.기프트카드 != null) ? sum(dy, r => r.기프트카드) : (s.some(r => r.기프트카드 != null) ? sum(s, r => r.기프트카드) : null) }; });
    dash.set('m_daily', drows.slice().reverse());
    dash.set('ov_daily', drows.filter(r => r.일자.slice(0, 7) === lastM)); $('ov-daily-title').textContent = (lastM ? mlabel(lastM) + ' ' : '') + '일별 판매 (대)';
    $('ov-month-title').textContent = F.year + '년 월별 판매 (대)';
    dash.set('m_week', [...group(S, r => weekStart(r.일자))].sort((a, b) => a[0] < b[0] ? -1 : 1).map(([w, g]) => { const st = ST.filter(r => weekStart(r.일자) === w); return { 주: w, 판매: sum(g, r => r.수량), 점포일당: st.length ? r2(sum(st, r => r.판매) / st.length) : null }; }));
    { const wk = [...group(drows, r => r.일자.slice(0, 7) + '|' + weekStart(r.일자))].sort((a, b) => a[0] < b[0] ? -1 : 1); let lastM2 = '', n = 0;
      dash.set('p_week', wk.map(([k, g]) => { const m = k.slice(0, 7); if (m !== lastM2) { lastM2 = m; n = 0; } n++; const 판매 = sum(g, r => r.판매), tg = g[0].일목표;
        return { 월: mlabel(m), 주차: n + '주차', 기간: g[0].일자.slice(5).replace('-', '/') + '~' + g[g.length - 1].일자.slice(5).replace('-', '/'), 일수: g.length, 판매, 일평균: r1(판매 / g.length), 일목표: tg, 목표대비: tg ? pct(판매 / g.length, tg) : null, 점포일: sum(g, r => r.점포일), 점포일당: sum(g, r => r.점포일) ? r2(판매 / sum(g, r => r.점포일)) : null, 방문자: sum(g, r => r.방문자), 전환율: pct(판매, sum(g, r => r.방문자)) }; }).reverse()); }
    dash.set('ov_hour', [...group(S.filter(r => r.시 != null && r.시 >= 9 && r.시 <= 20), r => +r.시)].sort((a, b) => a[0] - b[0]).map(([h, g]) => ({ 시간: h, 판매: sum(g, r => r.수량) })));
    dash.set('ov_wday', WD.map(w => { const g = S.filter(r => r.요일 === w), d = uniq(g, r => r.일자); return d ? { 요일: w, 판매: sum(g, r => r.수량), 일평균: r1(sum(g, r => r.수량) / d) } : null; }).filter(Boolean));
    const heat = []; WD.forEach(w => { const g = S.filter(r => r.요일 === w), d = uniq(g, r => r.일자); if (!d) return; for (let h = 9; h <= 19; h++) heat.push({ 요일: w, 시간: h, 일평균: r1(sum(g.filter(r => +r.시 === h), r => r.수량) / d) }); }); dash.set('m_heat', heat);
    dash.set('ov_kind', [...group(ST.filter(r => r.구분), r => r.구분)].map(([k, g]) => Object.assign({ 구분: k }, storeStats(g))).sort((a, b) => b.점포일당 - a.점포일당));
    // 점포
    dash.set('s_brand_kind', [...group(ST.filter(r => r.브랜드), r => r.브랜드 + '|' + (r.구분 || '미구분'))].map(([k, g]) => Object.assign({ 브랜드: g[0].브랜드, 구분: g[0].구분 || '미구분' }, storeStats(g))).sort((a, b) => b.점포일당 - a.점포일당));
    dash.set('s_brand', [...group(ST.filter(r => r.브랜드), r => r.브랜드)].map(([k, g]) => Object.assign({ 브랜드: k, 점포수: uniq(g, r => r.점포코드) }, storeStats(g))).sort((a, b) => b.판매 - a.판매));
    const brands = [...new Set(ST.map(r => r.브랜드).filter(Boolean))].sort((a, b) => sum(ST.filter(r => r.브랜드 === b), r => r.판매) - sum(ST.filter(r => r.브랜드 === a), r => r.판매));
    dash.set('s_brand_month', months.map(m => { const g = ST.filter(r => r.월 === m && r.점포코드); const o = { 월: mlabel(m), 전체: uniq(g, r => r.점포코드), 점포일: g.length }; brands.forEach(b => o[b] = uniq(g.filter(r => r.브랜드 === b), r => r.점포코드)); return o; }));
    dash.set('s_brand_month_days', months.map(m => { const g = ST.filter(r => r.월 === m); const o = { 월: mlabel(m), 전체: g.length, 점포일: g.length }; brands.forEach(b => o[b] = g.filter(r => r.브랜드 === b).length); return o; }));
    ['s_brand_month', 's_brand_month_days'].forEach((id, i) => { const thead = document.querySelector('table[data-source=' + id + '] thead tr'), tbody = document.querySelector('table[data-source=' + id + '] tbody');
      if (thead) { thead.innerHTML = '<th data-field="월">월</th>' + brands.map(b => '<th class="n" data-field="' + b + '">' + b + '</th>').join('') + (i === 0 ? '<th class="n" data-field="전체">전체 점포</th><th class="n" data-field="점포일">점포·일</th>' : '<th class="n" data-field="전체">전체</th>'); tbody.dataset.cols = ['월'].concat(brands, i === 0 ? ['전체', '점포일'] : ['전체']).join(','); tbody.dataset.fmts = ''; } });
    dash.set('s_slot', [...group(ST.filter(r => r.시간대), r => r.시간대)].map(([k, g]) => Object.assign({ 시간대: k }, storeStats(g))).sort((a, b) => b.점포일 - a.점포일));
    dash.set('s_new', [...group(ST.filter(r => r.신규), r => r.신규)].map(([k, g]) => Object.assign({ 구분: k }, storeStats(g))).sort((a, b) => b.점포일 - a.점포일));
    const visits = new Map(); ST.filter(r => r.점포코드).slice().sort((a, b) => a.일자 < b.일자 ? -1 : 1).forEach(r => { const n = (visits.get(r.점포코드) || 0) + 1; visits.set(r.점포코드, n); r._n = n; });
    dash.set('s_visit', [1, 2, 3, 4, 5].map(n => { const g = ST.filter(r => n < 5 ? r._n === n : r._n >= 5); return g.length ? { 차수: n < 5 ? n : '5+', 점포일당: r2(sum(g, r => r.판매) / g.length), 점포일: g.length } : null; }).filter(Boolean));
    dash.set('s_dist', [['0대', v => v === 0], ['1~2대', v => v >= 1 && v <= 2], ['3~5대', v => v >= 3 && v <= 5], ['6~9대', v => v >= 6 && v <= 9], ['10대 이상', v => v >= 10]].map(([k, t]) => { const g = ST.filter(r => t(+r.판매)); return { 구간: k, 점포일: g.length, 비중: pct(g.length, ST.length) }; }));
    STORES = [...group(ST.filter(r => r.점포코드), r => r.점포코드)].map(([k, g]) => { const d = g.map(r => r.일자).sort(); return { 점포코드: k, 점포명: g[0].점포명, 브랜드: g[0].브랜드, 구분: g[0].구분, 구: g[0].구, 판매: sum(g, r => r.판매), 진행일: g.length, 일당: r2(sum(g, r => r.판매) / g.length), 미판매일: g.filter(r => +r.판매 === 0).length, 첫진행: d[0], 마지막진행: d[d.length - 1] }; }).sort((a, b) => b.판매 - a.판매);
    storeSearch();
    // 지역
    const sido = r => r.시도 || '미상';
    dash.set('r_sido', [...group(ST, sido)].map(([k, g]) => ({ 시도: k, 판매: sum(g, r => r.판매) })).sort((a, b) => b.판매 - a.판매));
    dash.set('r_zone', [...group(ST.filter(r => r.권역), r => r.권역)].map(([k, g]) => ({ 권역: k, 판매: sum(g, r => r.판매), 점포일: g.length })).sort((a, b) => b.판매 - a.판매));
    dash.set('r_depot', [...group(ST.filter(r => r.지점), r => r.지점)].map(([k, g]) => Object.assign({ 지점: k, 점포수: uniq(g, r => r.점포코드) }, storeStats(g))).sort((a, b) => b.판매 - a.판매));
    dash.set('r_month_depot', months.map(m => { const g = ST.filter(r => r.월 === m); const o = { 월: mlabel(m), 판매: sum(g, r => r.판매) }; ['South Seoul', 'East Seoul', 'Incheon', 'Suwon'].forEach(z => o[z] = sum(g.filter(r => r.지점 === z), r => r.판매)); return o; }));
    dash.set('r_gu', [...group(ST.filter(r => r.구), r => (r.시도 || '') + '|' + r.구)].map(([k, g]) => Object.assign({ 시도: g[0].시도 || '', 구: g[0].구, 점포수: uniq(g, r => r.점포코드) }, storeStats(g))).sort((a, b) => b.판매 - a.판매));
    dash.set('r_month_sido', months.map(m => { const g = ST.filter(r => r.월 === m); const o = { 월: mlabel(m), 판매: sum(g, r => r.판매) }; ['서울', '경기', '인천'].forEach(s => o[s] = sum(g.filter(r => r.시도 === s), r => r.판매)); o.기타 = o.판매 - o.서울 - o.경기 - o.인천; return o; }));
    // 상품·고객
    share('x_color', S, '색상', r => r.색상); share('x_route', S, '경로', r => r.경로);
    const topColors = share('x_color', S, '색상', r => r.색상).slice(0, 6).map(r => r.색상);
    const cm = []; months.forEach(m => { const g = S.filter(r => r.월 === m), t = sum(g, r => r.수량); topColors.forEach(c => cm.push({ 월: mlabel(m), 색상: c, 비중: pct(sum(g.filter(r => r.색상 === c), r => r.수량), t) })); }); dash.set('x_color_month', cm);
    const lg = $('x-color-legend'); lg.innerHTML = topColors.map((c, i) => `<span><i data-c="${i}"></i>${c}</span>`).join('');
    const conv = []; mrows.forEach(m => { conv.push({ 월: m.월, 지표: '회원가입 완료율', 값: m.회원가입률 }); conv.push({ 월: m.월, 지표: '카카오 채널 추가율', 값: m.카카오율 }); conv.push({ 월: m.월, 지표: '방문자 대비 판매', 값: m.전환율 }); }); dash.set('x_conv', conv);
    // CVS 차용 (브랜드 필터만 적용)
    const C = D.cvs.filter(r => matchYM(r) && (!F.brand || r.브랜드 === F.brand));
    dash.set('c_sum', [{ 출고: sum(C, r => r.출고), 반납: sum(C, r => r.반납), 미반납: sum(C, r => r.출고) - sum(C, r => r.반납), 건수: C.length, 점포수: uniq(C.filter(r => r.점포코드 || r.점포명), r => r.점포코드 || r.점포명) }]);
    dash.set('c_month', [...group(C, r => r.월)].sort().map(([m, g]) => ({ 월: mlabel(m), 출고: sum(g, r => r.출고), 반납: sum(g, r => r.반납) })));
    dash.set('c_brand', [...group(C.filter(r => r.브랜드), r => r.브랜드)].map(([k, g]) => ({ 브랜드: k, 출고: sum(g, r => r.출고), 반납: sum(g, r => r.반납) })).sort((a, b) => b.출고 - a.출고));
    dash.set('c_rows', C.slice().sort((a, b) => a.일자 < b.일자 ? 1 : -1).map(r => ({ 일자: r.일자, 점포명: r.점포명, 브랜드: r.브랜드, 출고: r.출고, 반납: r.반납, 반납일: r.반납일 || '', 상태: r.반납 >= r.출고 && r.출고 ? '반납 완료' : (r.반납 ? '일부 반납' : '미반납') })));
    // 피드백
    const fb = D.feedback.filter(r => (!F.year || String(r.연도) === F.year) && (!F.month || r.월 === parseInt(F.month.slice(5, 7))));
    const byW = group(fb, r => r.연도 + '-' + String(r.월).padStart(2, '0') + '|' + r.주차);
    $('fb-list').innerHTML = [...byW].sort((a, b) => a[0] < b[0] ? 1 : -1).map(([k, g]) => `<div class="card fb-week"><h3>${parseInt(k.slice(5, 7))}월 ${g[0].주차}</h3>${g.map(r => `<div class="fb-item"><b>${r.유형}</b><div>${r.내용.replace(/</g, '&lt;')}</div></div>`).join('')}</div>`).join('') || '<p class="note">해당 기간 피드백이 없습니다.</p>';
    funnel();
    // 작년 비교
    compare();
    inventory();
    markNoFilter(); dash.render();
  }
  let STORES = [];
  function storeSearch() {
    const q = ($('store-q').value || '').trim().toLowerCase();
    const list = q ? STORES.filter(o => [o.점포명, o.브랜드, o.구, o.점포코드].some(v => v && String(v).toLowerCase().includes(q))) : STORES;
    dash.set('s_stores', list.slice(0, q ? 200 : 60)); $('store-count').textContent = (q ? list.length + '곳 중 ' + Math.min(200, list.length) + '곳' : '판매 순 60곳 · 전체 ' + STORES.length + '곳');
  }
  function markNoFilter() {
    // 방문자·기프트카드는 데일리 리포트 기준이라 브랜드·구분 필터가 적용되지 않음
    const on = bkActive(); ['ov-sub'].forEach(() => {});
    document.querySelectorAll('[data-field="방문자"],[data-field="전환율"],[data-field="기프트카드"],[data-field="복수구매"]').forEach(el => { const c = el.closest('.kpi, .card, .hero-stats > div'); if (c) c.classList.toggle('nofilter', on && !c.classList.contains('hero')); });
  }
  function renderChips() {
    const parts = [F.year + '년', F.month ? mlabel(F.month) : '전체 달', F.brand, F.kind].filter(Boolean);
    $('chips').textContent = parts.join(' · ') + (bkActive() ? ' (방문자·기프트카드는 브랜드·구분 필터 미적용)' : '');
  }


  // ---------- 활동 퍼널 (Activation 시트) · 운영 모습 (내부 활동 요약) ----------
  function funnel() {
    const inYM = r => (!F.year || r.월.slice(0, 4) === F.year) && (!F.month || r.월 === F.month);
    let Fm = D.funnel.filter(inYM), fallback = '';
    if (!Fm.length && D.funnel.length) {   // 고른 달의 Activation 자료가 아직 없으면 자료가 있는 가장 최근 달을 보여 준다
      const months = D.funnel.map(r => r.월).sort(); const want = F.month || (F.year ? F.year + '-12' : months[months.length - 1]);
      const last = months.filter(m => m <= want).pop() || months[months.length - 1];
      Fm = D.funnel.filter(r => r.월 === last); fallback = (F.month ? mlabel(F.month) : F.year + '년') + ' RRP Activation 자료는 아직 없어 ' + parseInt(last.slice(5, 7)) + '월 자료를 보여 줍니다 · ';
    }
    const agg = g => { const o = { 접촉: sum(g, r => r.접촉), 방문자: g.some(r => r.방문자) ? sum(g, r => r.방문자) : null, 접촉추정: g.some(r => r.접촉추정), 응대: sum(g, r => r.응대), 판매: sum(g, r => r.판매), 시용: sum(g, r => r.시용), 웹가입: sum(g, r => r.웹가입), 카카오: sum(g, r => r.카카오), 운영일: sum(g, r => r.운영일), 근무시간: sum(g, r => r.근무시간), 프로모터: g.length ? r1(sum(g, r => r.프로모터) / g.length) : null };
      o.응대율 = o.방문자 ? pct(o.응대, o.방문자) : pct(o.응대, o.접촉); o.접촉응대율 = pct(o.응대, o.접촉); o.응대구매율 = pct(o.판매, o.응대); o.접촉구매율 = o.접촉 ? r2(o.판매 / o.접촉 * 100) : null; o.방문자구매율 = o.방문자 ? r2(o.판매 / o.방문자 * 100) : null; o.접촉배수 = (o.접촉 && o.방문자) ? r2(o.접촉 / o.방문자) : null; o.웹가입율 = pct(o.웹가입, o.판매); o.카카오율 = pct(o.카카오, o.판매); o.시용율 = pct(o.시용, o.판매); o.일당시간 = o.운영일 ? r1(o.근무시간 / o.운영일) : null; return o; };
    const k = agg(Fm);
    if (fallback && FR) {
      // 프로모터 = 하루 팀 수 × 2 − 1인 팀 수 (스케줄 탭), 하루 시간 = 판매 데이터 탭의 팀·일 활동 시작~종료 평균 (변환 때 meta 에 저장)
      const mf = (D.meta.files || []).filter(x => (!F.year || String(x.연도) === F.year) && (!F.month || x.연도 + '-' + String(x.월).padStart(2, '0') === F.month) && x.활동시간 != null);
      const ms = (MROWS || []).filter(x => (!F.month || x.월키 === F.month) && x.하루팀수);
      const promo = ms.length ? Math.round(ms.reduce((a, x) => a + x.하루팀수 * 2 - ((mf.find(y => y.연도 + '-' + String(y.월).padStart(2, '0') === x.월키) || {}).일인팀_하루 || 0), 0) / ms.length) : null;
      const hrs = mf.length ? r1(mf.reduce((a, x) => a + x.활동시간, 0) / mf.length) : null;
      Object.assign(k, { 판매: FR.판매, 접촉구매율: FR.전환율, 웹가입: FR.회원가입, 웹가입율: FR.회원가입률, 카카오: FR.카카오, 카카오율: FR.카카오율, 운영일: FR.일수, 시용: null, 시용율: null, 프로모터: promo, 일당시간: hrs }); }
    dash.set('f_kpi', [k]);
    const tagOf = i => fallback ? (i <= 2 ? (F.month ? mlabel(F.month) : F.year + '년') + ' 리포트 기준' : i === 3 ? 'Activation 자료 없음' : (F.month ? mlabel(F.month) : F.year + '년') + ' 리포트 기준 (스케줄 탭 계산)') : '';
    document.querySelectorAll('#fn-kpis .fn-tag').forEach((el, i) => { el.textContent = tagOf(i); }); const vb = $('fn-vs'); if (vb) vb.textContent = fallback ? '방문자 대비' : '접촉 대비';
    const ym = m => m.slice(0, 4) + '년 ' + parseInt(m.slice(5, 7)) + '월';
    $('fn-sub').textContent = Fm.length ? fallback + ym(Fm[0].월) + ' ~ ' + ym(Fm[Fm.length - 1].월) + ' · RRP Activation Data 기준' + (k.접촉추정 ? ' · 접촉은 방문자×1.5 추정' : '') : '해당 기간 자료 없음';
    const ct = $('fn-ctag'); if (ct) ct.textContent = k.접촉추정 ? '추정' : '';
    dash.set('f_funnel', [{ 단계: '접촉 (노출)', 값: k.접촉, 비율: null }, { 단계: '방문자 (부스)', 값: k.방문자, 비율: k.접촉 && k.방문자 ? r1(k.방문자 / k.접촉 * 100) : null }, { 단계: '1:1 응대', 값: k.응대, 비율: k.응대율 }, { 단계: '판매', 값: k.판매, 비율: k.응대구매율 }, { 단계: '웹 회원가입', 값: k.웹가입, 비율: k.웹가입율 }, { 단계: '카카오 구독', 값: k.카카오, 비율: k.카카오율 }]);
    const teamDays = m => { const sc = D.sched.filter(r => r.팀 && r.월 === m); const days = group(sc, r => r.일자); return [...days.values()].reduce((a, x) => a + uniq(x, r => r.팀), 0); };
    const mrows = Fm.map(r => { const o = Object.assign({ 월: mlabel(r.월), 월키: r.월 }, agg([r])); const td = teamDays(r.월); o.팀일 = td || null; o.팀당접촉 = td ? r1(o.접촉 / td) : null; o.팀당응대 = td ? r1(o.응대 / td) : null; return o; });
    // Activation 자료가 아직 없는 달은 보고용 리포트로 채운다 (방문자·판매·회원가입·카카오·운영일·팀일·프로모터·시간). 접촉·1:1 응대·시용은 Activation 에만 있어 비워 둔다.
    { const have = new Set(D.funnel.map(r => r.월)); const months = [...new Set(D.daily.map(r => r.일자.slice(0, 7)))].filter(m => !have.has(m) && (!F.year || m.slice(0, 4) === F.year) && (!F.month || m === F.month)).sort();
      months.forEach(m => { const DY = D.daily.filter(r => r.일자.slice(0, 7) === m); if (!DY.length) return;
        const dsum = k => DY.some(r => r[k] != null) ? sum(DY, r => r[k]) : null, dbase = k => sum(DY.filter(r => r[k] != null), r => r.판매);
        const o = { 월: mlabel(m) + ' (리포트)', 월키: m, 리포트: true, 접촉: null, 방문자: sum(DY, r => r.방문자) || null, 응대: null, 판매: sum(DY, r => r.판매), 시용: null, 웹가입: dsum('회원가입'), 카카오: dsum('카카오'), 운영일: DY.length, 응대율: null, 접촉응대율: null, 응대구매율: null, 접촉구매율: null, 시용율: null };
        o.방문자구매율 = o.방문자 ? r2(o.판매 / o.방문자 * 100) : null; o.웹가입율 = o.웹가입 != null ? pct(o.웹가입, dbase('회원가입')) : null; o.카카오율 = o.카카오 != null ? pct(o.카카오, dbase('카카오')) : null;
        const mf = (D.meta.files || []).find(x => x.연도 + '-' + String(x.월).padStart(2, '0') === m) || {}; const mr = (MROWS || []).find(x => x.월키 === m);
        o.프로모터 = mr && mr.하루팀수 ? Math.round(mr.하루팀수 * 2 - (mf.일인팀_하루 || 0)) : null; o.일당시간 = mf.활동시간 != null ? r1(mf.활동시간) : null; o.근무시간 = o.일당시간 != null ? r1(o.일당시간 * o.운영일) : null;
        const dset = new Set(DY.map(r => r.일자)); const sc = D.sched.filter(r => r.팀 && r.월 === m && dset.has(r.일자)); const td = [...group(sc, r => r.일자).values()].reduce((a, x) => a + uniq(x, r => r.팀), 0);   // 진행 중인 달은 리포트에 있는 날짜만
        o.팀일 = td || null; o.팀당접촉 = null; o.팀당응대 = null; mrows.push(o); }); }
    mrows.sort((a, b) => a.월키 < b.월키 ? -1 : 1); dash.set('f_month', mrows);
    // 리포트로만 채운 달의 접촉·1:1 응대·시용 추정: 같은 해 Activation 달들의 비율(접촉/방문자는 원본 접촉이 방문자와 다른 4~7월만, 응대/방문자, 판매/응대, 시용/판매)의 평균·범위를 적용
    { const reps = mrows.filter(r => r.리포트); const rep = F.month ? reps.find(r => r.월키 === F.month) : (reps.filter(r => r.운영일 >= 10).pop() || reps.pop()); /* 달을 안 고르면 운영일 10일 이상인 최근 달 */ const base = D.funnel.filter(r => r.방문자 && r.응대 && (!rep || r.월.slice(0, 4) === rep.월키.slice(0, 4)));
      const est = []; const et = $('f-est-title');
      if (rep && base.length) {
        const stat = xs => ({ min: Math.min(...xs), max: Math.max(...xs), mean: xs.reduce((a, x) => a + x, 0) / xs.length, n: xs.length });
        const row = (지표, 근거, s, f, fmtR, note) => est.push({ 지표, 근거: 근거 + ' (' + s.n + '달)', 비율: fmtR(s.min) + ' ~ ' + fmtR(s.max) + ' · 평균 ' + fmtR(s.mean), 추정: Math.round(f(s.mean)), 범위: d3.format(',')(Math.round(Math.min(f(s.min), f(s.max)))) + ' ~ ' + d3.format(',')(Math.round(Math.max(f(s.min), f(s.max)))), 비고: note });
        const pr = v => d3.format('.1f')(v) + '%', px = v => d3.format('.2f')(v) + '배';
        const cm = base.filter(r => !r.접촉추정); if (cm.length && rep.방문자) { const s = stat(cm.map(r => r.접촉 / r.방문자)); row('접촉 (전체)', '접촉 ÷ 방문자', s, m => rep.방문자 * m, px, '원본 접촉이 방문자와 다른 달만'); }
        if (rep.방문자) { const s = stat(base.map(r => r.응대 / r.방문자 * 100)); row('1:1 응대 ① 방문자 기준', '응대 ÷ 방문자', s, m => rep.방문자 * m / 100, pr, ''); }
        { const s = stat(base.map(r => r.판매 / r.응대 * 100)); row('1:1 응대 ② 판매 기준', '판매 ÷ 응대', s, m => rep.판매 / (m / 100), pr, '판매가 많으면 응대도 많다고 본 값'); }
        { const s = stat(base.map(r => r.시용 / r.판매 * 100)); row('시용', '시용 ÷ 판매', s, m => rep.판매 * m / 100, pr, ''); }
        // ③ 팀·일 기준: 팀·일당 방문자가 그 달과 비슷한(±30%) 달들의 팀·일당 접촉·응대 × 그 달 팀·일 (팀 수 변화를 직접 반영)
        if (rep.팀일 && rep.방문자) { const vpt = rep.방문자 / rep.팀일; const sim = base.map(r => ({ r, td: teamDays(r.월) })).filter(x => x.td && Math.abs(x.r.방문자 / x.td / vpt - 1) <= 0.3);
          const pn = v => d3.format('.1f')(v) + '명';
          const cs = sim.filter(x => !x.r.접촉추정); if (cs.length) { const s = stat(cs.map(x => x.r.접촉 / x.td)); row('접촉 ③ 팀·일 기준', '접촉 ÷ 팀·일, 팀·일당 방문자 비슷한 달', s, m => rep.팀일 * m, pn, '팀·일 ' + d3.format(',')(rep.팀일) + ' × 팀·일당 접촉'); }
          if (sim.length) { const s = stat(sim.map(x => x.r.응대 / x.td)); row('1:1 응대 ③ 팀·일 기준', '응대 ÷ 팀·일, 팀·일당 방문자 비슷한 달', s, m => rep.팀일 * m, pn, '팀·일 ' + d3.format(',')(rep.팀일) + ' × 팀·일당 응대'); } }
        if (et) et.textContent = rep.월.replace(' (리포트)', '') + ' 추정 (다른 달 Activation 비율 적용)';
      } else if (et) et.textContent = '추정 (자료 없음)';
      dash.set('f_est', est); }
    const rate = [], reg = []; mrows.forEach(m => { if (m.응대율 != null) rate.push({ 월: m.월, 지표: '응대율 (방문자 대비)', 값: m.응대율 }); if (m.응대구매율 != null) rate.push({ 월: m.월, 지표: '구매율 (응대 대비)', 값: m.응대구매율 }); if (m.접촉구매율 != null) rate.push({ 월: m.월, 지표: '구매율 (접촉 대비)', 값: m.접촉구매율 }); if (m.웹가입율 != null) reg.push({ 월: m.월, 지표: '웹 회원가입', 값: m.웹가입율 }); if (m.카카오율 != null) reg.push({ 월: m.월, 지표: '카카오 구독', 값: m.카카오율 }); });
    dash.set('f_rate', rate); dash.set('f_reg', reg);
    const years = [...new Set(D.funnel.map(r => r.월.slice(0, 4)))].sort(); const cur = years[years.length - 1], prev = years[years.length - 2];
    const cmp = []; for (let m = 1; m <= 12; m++) { const mm = String(m).padStart(2, '0'); const a = D.funnel.find(r => r.월 === cur + '-' + mm), b = prev && D.funnel.find(r => r.월 === prev + '-' + mm); if (!a && !b) continue; cmp.push({ 월: m + '월', 연도: '올해', 값: a ? pct(a.응대, a.방문자 || a.접촉) : null }); cmp.push({ 월: m + '월', 연도: '작년', 값: b ? pct(b.응대, b.방문자 || b.접촉) : null }); }
    dash.set('f_cmp', cmp);
    // 운영 모습
    const Om = D.ops.filter(inYM); const tot = sum(Om, r => r.팀일);
    const w = f => tot ? r2(sum(Om, r => (f(r) || 0) * r.팀일) / tot) : null;
    const dist = {}; Om.forEach(r => (r.시작분포 || []).forEach(d => { dist[d.시각] = (dist[d.시각] || 0) + d.비율 * r.팀일; }));
    dash.set('o_start', Object.keys(dist).sort().map(t => ({ 시각: t, 비율: r1(dist[t] / tot) })));
    const last = Om[Om.length - 1];
    dash.set('o_kpi', [Om.length ? { 시작중앙값: last.시작중앙값 + (Om.length > 1 ? ' (최근 달)' : ''), '10시30분전시작비율': w(r => r['10시30분전시작비율']), 평균활동시간: w(r => r.평균활동시간), 팀일: tot, 하루방문점포: w(r => r.하루방문점포), 이동팀일비율: w(r => r.이동팀일비율), 팀일당판매: w(r => r.팀일당판매), 미판매율: w(r => r.미판매율) } : {}]);
    dash.set('o_month', Om.map(r => Object.assign({}, r, { 월: mlabel(r.월) })));
  }

  // ---------- 작년 비교 ----------
  // ---------- 디바이스 재고 (메일의 재고 표, 필터와 무관하게 전 기간) ----------
  // 재고 관리: 위 연도·월 필터는 날짜별 표·그래프에만 적용한다 (누계·월별 표·최근 잔여는 전 기간)
  const dayOk = d => (!F.year || String(d).slice(0, 4) === F.year) && (!F.month || String(d).slice(0, 7) === F.month);
  function inventory() {
    mposCheck();
    const I = D.inv || []; if (!I.length) return;
    const COLORS = ['제트 블랙', '네이비 블루', '로즈 골드', '실버'];
    const days = [...new Set(I.map(r => r.일자))].sort();
    const salesOf = new Map(); D.daily.forEach(r => salesOf.set(r.일자, (salesOf.get(r.일자) || 0) + (+r.판매 || 0)));
    const mposOf = new Map(); D.sales.forEach(r => { if (String(r.경로 || '').startsWith('MPOS')) mposOf.set(r.일자, (mposOf.get(r.일자) || 0) + (+r.수량 || 1)); });
    let daily = days.map(d => { const g = I.filter(r => r.일자 === d), dg = g.filter(r => r.구분 === '주간'), ng = g.filter(r => r.구분 === '야간');
      // 공용: 야간이 주간 마감을 그대로 이어받는 날(12월~)은 재고가 하나라 마감은 야간 행, 시작은 주간 행만 센다
      const shared = ng.length > 0 && dg.length > 0 && ng.every(n => { const m = dg.find(x => x.색상 === n.색상); return m && m.마감 === n.전일; });
      const inc = sum(g, r => r.입고), used = sum(g, r => r.소진), close = shared ? sum(ng, r => r.마감) : sum(g, r => r.마감), prev = shared ? sum(dg, r => r.전일) : sum(g, r => r.전일), sales = salesOf.has(d) ? salesOf.get(d) : null, mpos = mposOf.has(d) ? mposOf.get(d) : null;
      const memo = [...new Set(g.map(r => r.비고).filter(Boolean))].join(' · ');
      return { 일자: d, 공용: shared, 전일: prev, 입고: inc, 소진: used, 마감: close, 주간마감: shared ? null : sum(dg, r => r.마감), 야간마감: shared || !ng.length ? null : sum(ng, r => r.마감), MPOS: mpos, 판매: sales, 차이: mpos == null ? null : used - mpos, 비고: memo }; });
    // 고른 달이 있으면 타일(남은 수량·흐름)도 그 달 기준: 마감은 그 달 마지막 날, 입고·소진은 그 달 합
    const dailyAll = daily; const IF = I.filter(r => dayOk(r.일자)).length ? I.filter(r => dayOk(r.일자)) : I; daily = dailyAll.filter(r => dayOk(r.일자)).length ? dailyAll.filter(r => dayOk(r.일자)) : dailyAll;
    dash.set('i_daily', daily);
    const last = daily[daily.length - 1], lastG = IF.filter(r => r.일자 === last.일자);
    const usedTot = sum(IF, r => r.소진);
    dash.set('i_color', COLORS.map(c => { const dg = lastG.find(r => r.구분 === '주간' && r.색상 === c), ng = lastG.find(r => r.구분 === '야간' && r.색상 === c); const u = sum(IF.filter(r => r.색상 === c), r => r.소진); return last.공용 ? { 색상: c, 주간: null, 야간: null, 합계: ng ? ng.마감 : 0, 소진누계: u, 비중: usedTot ? r1(u / usedTot * 100) : null } : { 색상: c, 주간: dg ? dg.마감 : 0, 야간: ng ? ng.마감 : 0, 합계: (dg ? dg.마감 : 0) + (ng ? ng.마감 : 0), 소진누계: u, 비중: usedTot ? r1(u / usedTot * 100) : null }; }));
    // 디바이스 입고 내역 (device_in.json): 날짜별 색상 열 + 합계
    const DI = D.deviceIn || [];
    if (DI.length) {
      const rowsIn = [...group(DI, r => r.일자 + '|' + r.구분)].map(([k, g]) => { const d = g[0].일자; const o = { 일자: d, 구분: g[0].구분, 합계: sum(g, r => r.입고), 비고: [...new Set(g.map(r => r.비고).filter(Boolean))].join(' · ') }; COLORS.forEach(c => o[c] = sum(g.filter(r => r.색상 === c || (c === '실버' && r.색상 === '루나 실버')), r => r.입고)); return o; }).sort((a, b) => a.일자 < b.일자 ? -1 : a.일자 > b.일자 ? 1 : a.구분 < b.구분 ? 1 : -1);
      const tot = { 일자: '합계', 구분: '', 합계: sum(rowsIn, r => r.합계), 비고: '' }; COLORS.forEach(c => tot[c] = sum(rowsIn, r => r[c]));
      dash.set('i_in', rowsIn.concat([tot]));
    }
    // 야간 프리샘플링: 입고(device_in 의 샘플링용) vs 샘플링 MPOS 승인(sampling.json)
    const SM = D.sampling || [];
    if (SM.length) {
      const sin = DI.filter(r => /샘플링/.test(r.구분 || '') || /샘플링/.test(r.비고 || ''));
      const inC = {}; COLORS.forEach(c => inC[c] = sum(sin.filter(r => r.색상 === c), r => r.입고));
      const outC = {}; COLORS.forEach(c => outC[c] = sum(SM, r => (r.색상 || {})[c] || 0));
      const tin = sum(Object.values(inC), v => v), tout = sum(SM, r => r.수량);
      dash.set('sm_sum', [{ 입고: tin, 판매: tout, 잔여: tin - tout, 건수: sum(SM, r => r.건수), 금액: sum(SM, r => r.금액), 일수: SM.length, 취소: sum(SM, r => r.취소), 첫날: SM[0].일자, 끝날: SM[SM.length - 1].일자 }]);
      dash.set('sm_color', COLORS.map(c => ({ 색상: c, 입고: inC[c], 판매: outC[c], 잔여: inC[c] - outC[c] })));
      let bal = tin; dash.set('sm_daily', SM.map(r => { bal -= r.수량; const o = { 일자: r.일자, 건수: r.건수, 수량: r.수량, 금액: r.금액, 잔여: bal, 취소: r.취소 }; COLORS.forEach(c => o[c] = (r.색상 || {})[c] || 0); return o; }).filter(r => dayOk(r.일자)).reverse());
      const reg = {}; SM.forEach(r => Object.entries(r.지역 || {}).forEach(([k, v]) => reg[k] = (reg[k] || 0) + v));
      dash.set('sm_region', Object.entries(reg).map(([k, v]) => ({ 지역: k, 수량: v, 비중: tout ? r1(v / tout * 100) : null })).sort((a, b) => b.수량 - a.수량));
      const sasof = document.getElementById('sm-asof'); if (sasof) sasof.textContent = SM.map(r => r.일자.slice(5).replace('-', '/')).join(' · ');
    }
    const withSales = daily.filter(r => r.MPOS != null);
    const first = IF.filter(r => r.일자 === daily[0].일자);
    dash.set('i_sum', [{ 기준일: last.일자.slice(5).replace('-', '/'), 마감: last.마감, 주간: last.주간마감, 야간: last.공용 ? null : (last.야간마감 || 0), 입고: sum(IF.filter(r => r.입고 > 0 && !/이관|반출|DP|환불/.test(r.비고)), r => r.입고), 입고횟수: new Set(IF.filter(r => r.입고 > 0 && !/이관|반출|DP|환불/.test(r.비고)).map(r => r.일자 + r.구분)).size, 시작: sum(first, r => r.전일), 소진: usedTot, MPOS: sum(withSales, r => r.MPOS), 판매: sum(withSales, r => r.판매), 차이: sum(withSales, r => r.차이), 차이일수: withSales.filter(r => r.차이 !== 0).length, 일수: withSales.length }]);
    // 프런트 패널: 입고(panel.json, 색상별) vs 지급(판매 데이터의 Front Panel Color·Qty, 색상별)
    const P = D.panel || [];
    if (P.length) {
      const pin = new Map(), pret = new Map(); P.forEach(r => { if (+r.입고 >= 0) pin.set(r.일자, (pin.get(r.일자) || 0) + (+r.입고 || 0)); else pret.set(r.일자, (pret.get(r.일자) || 0) - r.입고); });   // 음수 입고 = 반납
      const p0 = [...pin.keys()].sort()[0] || ''; const pout = new Map(), poutC = new Map(); // poutC: 일자 → Map(색상 → 수량)
      D.sales.forEach(r => { if (+r.패널 > 0 && r.일자 >= p0) { pout.set(r.일자, (pout.get(r.일자) || 0) + +r.패널);
        const m = poutC.get(r.일자) || new Map(); (r.패널색상 ? String(r.패널색상).split('|') : ['(색상 없음):' + r.패널]).forEach(kv => { const i = kv.lastIndexOf(':'); const c = kv.slice(0, i), q = +kv.slice(i + 1) || 0; m.set(c, (m.get(c) || 0) + q); }); poutC.set(r.일자, m); } });
      const outByColor = new Map(); poutC.forEach(m => m.forEach((q, c) => outByColor.set(c, (outByColor.get(c) || 0) + q)));
      const pdays = [...new Set([...pin.keys(), ...pret.keys(), ...pout.keys()])].sort();
      let bal = 0; const prows = pdays.map(d => { const i = pin.get(d) || 0, o = pout.get(d) || 0, rt = pret.get(d) || 0; bal += i - o - rt; return { 일자: d, 입고: i, 반납: rt, 지급: o, 잔여: bal, 지급건수: D.sales.filter(r => r.일자 === d && +r.패널 > 0).length, 비고: [...new Set(P.filter(r => r.일자 === d).map(r => r.비고).filter(Boolean))].join(' · ') }; });
      dash.set('p_daily', prows.filter(r => dayOk(r.일자)).reverse());
      const tin = sum(P.filter(r => +r.입고 > 0), r => r.입고), tout = sum([...pout.values()], v => v), tret = sum([...pret.values()], v => v);
      dash.set('p_sum', [{ 입고: tin, 지급: tout, 반납: tret, 잔여: tin - tout - tret, 입고횟수: pin.size, 지급일수: pout.size, 마지막지급: pdays.length ? pdays[pdays.length - 1] : null }]);
      const pasof = document.getElementById('p-asof'); if (pasof) pasof.textContent = pdays.length ? pdays[pdays.length - 1].slice(5).replace('-', '/') : '—';
      // 입고일별 × 색상별 표 (열 = 입고일, 행 = 색상)
      const pt = document.getElementById('p-in-table');
      const colors = [...new Set([...P.map(r => r.색상), ...outByColor.keys()])].map(c => ({ c, t: sum(P.filter(r => r.색상 === c && +r.입고 > 0), r => r.입고), rt: -sum(P.filter(r => r.색상 === c && +r.입고 < 0), r => r.입고), o: outByColor.get(c) || 0 })).sort((a, b) => b.t - a.t || b.o - a.o);
      const mkTable = (heads, rowsFn) => { const t = document.createElement('table'); const thead = document.createElement('thead'); const hr = document.createElement('tr');
        heads.forEach((h, i) => { const th = document.createElement('th'); th.textContent = h; if (i) th.className = 'n'; hr.appendChild(th); });
        thead.appendChild(hr); t.appendChild(thead); const tb = document.createElement('tbody');
        const addRow = (label, vals, bold) => { const tr = document.createElement('tr'); if (bold) tr.style.fontWeight = '600'; const td0 = document.createElement('td'); td0.textContent = label; tr.appendChild(td0); vals.forEach(v => { const td = document.createElement('td'); td.className = 'n'; td.textContent = v == null ? '' : (typeof v === 'number' ? d3.format(',')(v) : v); if (typeof v === 'number' && v < 0) td.style.color = 'var(--red, #c0392b)'; tr.appendChild(td); }); tb.appendChild(tr); };
        rowsFn(addRow); t.appendChild(tb); return t; };
      if (pt) { const dates = [...pin.keys()].sort(), rdates = [...pret.keys()].sort();
        pt.replaceChildren(mkTable(['색상', ...dates.map((d, i) => `${i + 1}차 ${d.slice(5).replace('-', '/')}`), '입고 합계', '지급', ...rdates.map(d => `반납 ${d.slice(5).replace('-', '/')}`), '잔여', '잔여 %'], addRow => {
          colors.forEach(({ c, t: ct, rt, o }) => addRow(c, [...dates.map(d => sum(P.filter(r => r.일자 === d && r.색상 === c && +r.입고 > 0), r => r.입고)), ct, o, ...rdates.map(d => -sum(P.filter(r => r.일자 === d && r.색상 === c && +r.입고 < 0), r => r.입고)), ct - o - rt, ct ? r1((ct - o - rt) / ct * 100).toFixed(1) : '']));
          addRow('합계', [...dates.map(d => pin.get(d) || 0), tin, tout, ...rdates.map(d => pret.get(d) || 0), tin - tout - tret, tin ? r1((tin - tout - tret) / tin * 100).toFixed(1) : ''], true); })); }
      // 일자별 × 색상별 지급 표 (행 = 일자 최신순, 열 = 색상)
      const po = document.getElementById('p-out-table');
      if (po) { const odays = [...poutC.keys()].filter(dayOk).sort().reverse(); const oc = colors.filter(x => x.o > 0);
        const title = document.getElementById('p-out-title'); if (title) title.textContent = (F.month ? mlabel(F.month) + ' ' : '') + '일자별 색상별 패널 지급 (개)';
        if (!odays.length) { po.replaceChildren(Object.assign(document.createElement('p'), { className: 'note', textContent: '이 기간에는 패널 지급 기록이 없습니다.' })); }
        else po.replaceChildren(mkTable(['일자', ...oc.map(x => x.c), '합계'], addRow => {
          odays.forEach(d => { const m = poutC.get(d); addRow(d.slice(5).replace('-', '/'), [...oc.map(x => m.get(x.c) || 0), pout.get(d) || 0]); });
          addRow('합계', [...oc.map(x => sum(odays, d => poutC.get(d).get(x.c) || 0)), sum(odays, d => pout.get(d) || 0)], true); })); }
      dash.set('p_color', [...group(P, r => r.색상)].map(([c, g]) => ({ 색상: c, 입고: sum(g, r => r.입고), 비중: tin ? r1(sum(g, r => r.입고) / tin * 100) : null })).sort((a, b) => b.입고 - a.입고));
    }
    // 스타벅스 기프트카드 → 편의점 5천원 쿠폰: 입고(gift.json) vs 사용(판매 데이터의 기프트카드 제공 수량). 전환일(gift.json 의 전환 행) 전 사용은 스타벅스, 이후는 편의점 쿠폰으로 센다.
    const GP = (D.gift || []).filter(r => r.기간);
    const G = (D.gift || []).filter(r => !r.기간);
    if (G.length) {
      const sw = (G.find(r => r.전환) || {}).일자 || '9999-12-31';
      const kindOf = d => d >= sw ? '편의점 쿠폰' : '스타벅스';
      const gin = new Map(); G.forEach(r => gin.set(r.일자, (gin.get(r.일자) || 0) + (+r.입고 || 0)));
      const g0 = [...gin.keys()].sort()[0] || '';
      const gout = new Map(); D.sales.forEach(r => { if (+r.기프트카드 > 0 && r.일자 >= g0 && r.일자 < sw) gout.set(r.일자, (gout.get(r.일자) || 0) + +r.기프트카드); });
      // 전환일부터는 판매 데이터 탭의 기프트카드 열이 스타벅스만 적어 쿠폰이 빠지므로, 일별 리포트의 사은품 제공 수량(쿠폰+스타벅스)으로 센다
      D.daily.forEach(r => { if (+r.기프트카드 > 0 && r.일자 >= sw) gout.set(r.일자, (gout.get(r.일자) || 0) + +r.기프트카드); });
      const gdays = [...new Set([...gin.keys(), ...gout.keys()])].sort();
      const bal = { '스타벅스': 0, '편의점 쿠폰': 0 };
      const grows = []; gdays.forEach(d => { const k = kindOf(d), o = gout.get(d) || 0, ins = G.filter(r => r.일자 === d); const memoOf = kk => [...new Set(ins.filter(r => (r.종류 || '스타벅스') === kk).map(r => r.비고).filter(Boolean))].join(' · '); const ks = [...new Set(ins.filter(r => r.입고 > 0 || r.사용 > 0).map(r => r.종류 || '스타벅스'))]; if (o > 0 || !ks.length) { if (!ks.includes(k)) ks.push(k); } const man = kk => sum(ins.filter(r => (r.종류 || '스타벅스') === kk), r => +r.사용 || 0), manOther = sum(ks.filter(kk => kk !== k), man); ks.sort((a, b) => a === k ? 1 : b === k ? -1 : 0).forEach(kk => { const i = sum(ins.filter(r => (r.종류 || '스타벅스') === kk), r => +r.입고 || 0), u = kk === k ? Math.max(0, o - manOther) : man(kk); bal[kk] += i - u; grows.push({ 일자: d, 종류: kk, 입고: i, 사용: u, 잔여: bal[kk], 비고: memoOf(kk) }); }); });
      dash.set('g_daily', grows.filter(r => dayOk(r.일자)).reverse());
      const kinds = ['스타벅스', '편의점 쿠폰'].map(k => { const i = sum(G.filter(r => (r.종류 || '스타벅스') === k), r => r.입고), o = sum(grows.filter(r => r.종류 === k), r => r.사용); return { 종류: k, 입고: i, 사용: o, 잔여: i - o, 입고횟수: new Set(G.filter(r => (r.종류 || '스타벅스') === k && r.입고 > 0).map(r => r.일자)).size, 사용일수: grows.filter(r => r.종류 === k && r.사용 > 0).length }; });
      dash.set('g_kind', kinds);
      const gtin = sum(G, r => r.입고), gtout = sum([...gout.values()], v => v), ks = kinds[0], kc = kinds[1];
      dash.set('g_sum', [{ 입고: gtin, 사용: gtout, 잔여: gtin - gtout, 입고횟수: gin.size, 사용일수: gout.size, 스타벅스잔여: ks.잔여, 스타벅스입고: ks.입고, 스타벅스사용: ks.사용, 쿠폰잔여: kc.잔여, 쿠폰입고: kc.입고, 쿠폰사용: kc.사용, 쿠폰사용일수: kc.사용일수 }]);
      const gact = grows.filter(r => r.입고 > 0 || r.사용 > 0).map(r => r.일자); const gasof = document.getElementById('g-asof'); if (gasof) gasof.textContent = gact.length ? gact[gact.length - 1].slice(5).replace('-', '/') : '—';
      dash.set('g_period', GP.map(p => { const inR = d => d >= p.시작 && (!p.끝 || d <= p.끝); const u = sum(gdays.filter(inR), d => gout.get(d) || 0), q = sum(D.daily.filter(r => inR(r.일자)), r => r.판매), nd = D.daily.filter(r => inR(r.일자)).length; return { 기간: p.시작.slice(5).replace('-', '/') + ' ~ ' + (p.끝 ? p.끝.slice(5).replace('-', '/') : ''), 사은품: p.사은품, 영업일: nd, 판매: q, 사용: u, 대당: q ? r2(u / q) : null, 비고: p.비고 }; }));
      dash.set('g_month', [...group(grows, r => r.일자.slice(0, 7))].map(([m, g]) => ({ 월: parseInt(m.slice(5)) + '월', 입고: sum(g, r => r.입고), 사용: sum(g, r => r.사용), 스타벅스사용: sum(g.filter(r => r.종류 === '스타벅스'), r => r.사용), 쿠폰사용: sum(g.filter(r => r.종류 === '편의점 쿠폰'), r => r.사용), 월말잔여: g[g.length - 1].잔여 })));
    }
    // 유니폼·물자: 입고(supply.json, 품목·규격별). 사용은 따로 세지 않는다.
    const U = D.supply || [];
    if (U.length) {
      const udays = [...new Set(U.map(r => r.일자))].sort();
      dash.set('u_sum', [...group(U, r => r.품목)].map(([item, g]) => ({ 품목: item, 입고: sum(g, r => r.입고 > 0 ? r.입고 : 0), 반납: -sum(g, r => r.입고 < 0 ? r.입고 : 0), 잔여: sum(g, r => r.입고), 단위: g[0].단위, 입고횟수: new Set(g.filter(r => r.입고 > 0).map(r => r.일자)).size })));
      dash.set('u_size', [...group(U, r => r.품목 + '|' + r.규격)].map(([k, g]) => ({ 품목: g[0].품목, 규격: g[0].규격, 입고: sum(g, r => r.입고 > 0 ? r.입고 : 0), 반납: -sum(g, r => r.입고 < 0 ? r.입고 : 0), 잔여: sum(g, r => r.입고) })));
      dash.set('u_rows', U.map(r => ({ 일자: r.일자, 품목: r.품목, 규격: r.규격, 입고: r.입고, 비고: r.비고 || '' })).sort((a, b) => a.일자 < b.일자 ? 1 : a.일자 > b.일자 ? -1 : 0));
      const uasof = document.getElementById('u-asof'); if (uasof) uasof.textContent = udays[udays.length - 1].slice(5).replace('-', '/');
    }
    const asof = document.getElementById('i-asof'); if (asof) asof.textContent = last.일자.slice(5).replace('-', '/'); const asof2 = document.getElementById('i-asof2'); if (asof2) asof2.textContent = last.일자.slice(5).replace('-', '/'); const ttl = document.getElementById('i-title'); if (ttl) ttl.textContent = F.month ? mlabel(F.month) + ' 말 남은 디바이스' : '지금 남은 디바이스'; const ttl2 = document.getElementById('i-title2'); if (ttl2) ttl2.textContent = F.month ? mlabel(F.month) + ' 재고 흐름' : '전체 재고 흐름'; const kl = document.getElementById('i-close-label'); if (kl) kl.textContent = F.month ? '월말 마감 재고' : '마감 재고 (최근)';
    { const cd = [...group(I, r => r.일자 + '|' + r.구분)].map(([k, g]) => { const o = { 일자: g[0].일자, 구분: g[0].구분, 소진: sum(g, r => r.소진), 마감: sum(g, r => r.마감) }; g.forEach(r => o[r.색상] = r.소진); return o; }).sort((a, b) => a.일자 < b.일자 ? 1 : a.일자 > b.일자 ? -1 : a.구분 < b.구분 ? -1 : 1).filter(r => dayOk(r.일자));
      const ct = { 일자: '합계', 구분: '', 소진: sum(cd, r => r.소진), 마감: null }; COLORS.forEach(c => ct[c] = sum(cd, r => r[c] || 0));
      dash.set('i_color_daily', F.month ? cd.concat([ct]) : cd);
      const cdc = document.getElementById('i-color-daily-card'); if (cdc) cdc.hidden = !F.month;
      const cdt = document.getElementById('i-color-daily-title'); if (cdt) cdt.textContent = (F.month ? mlabel(F.month) + ' ' : '') + '색상별 일별 소진 (대)'; }
  }

  // ---------- MPOS 결제 내역 vs 리포트 MPOS 판매 (날짜·색상별, 전 기간) ----------
  function mposCheck() {
    const M = D.mpos || []; if (!M.length) return;
    const COLORS = ['제트 블랙', '네이비 블루', '로즈 골드', '루나 실버'];
    const MPOS_NOTES = { '2026-12-04': '중복결제 1건(제트 블랙) → 12/7 페이를 통해 강제 환불 진행' };   // 날짜별 비고 (차이 사유)
    const nc = v => { const t = String(v || '').replace(/\s/g, ''); for (const c of COLORS) { if (t.includes(c.replace(/\s/g, ''))) return c; } return t || '(없음)'; };
    const rep = new Map();
    D.sales.forEach(r => { if (!String(r.경로 || '').startsWith('MPOS')) return; let o = rep.get(r.일자); if (!o) rep.set(r.일자, o = { 건수: 0, 수량: 0, 색상: {} }); const q = +r.수량 || 1; o.건수++; o.수량 += q; const c = nc(r.색상); o.색상[c] = (o.색상[c] || 0) + q; });
    const inv = new Map(); (D.inv || []).forEach(r => inv.set(r.일자, (inv.get(r.일자) || 0) + (+r.소진 || 0)));
    const days = [...new Set([...M.map(r => r.일자), ...rep.keys()])].sort();
    const mm = new Map(M.map(r => [r.일자, r]));
    const rows = days.map(d => { const m = mm.get(d), r = rep.get(d); const mq = m ? m.수량 : 0, rq = r ? r.수량 : 0;
      const cd = COLORS.map(c => { const a = m ? (m.색상[c] || 0) : 0, b = r ? (r.색상[c] || 0) : 0; return a === b ? null : `${c} ${a - b > 0 ? '+' : ''}${a - b}`; }).filter(Boolean).join(', ');
      return { 일자: d, 월: d.slice(0, 7), MPOS건수: m ? m.건수 : null, MPOS수량: m ? mq : null, 취소: m ? m.취소 : null, 리포트건수: r ? r.건수 : null, 리포트수량: r ? rq : null, 차이: (m && r) ? mq - rq : null, 소진: inv.has(d) ? inv.get(d) : null, 색상차이: cd || (m && r ? '일치' : '한쪽만 있음'), 상태: !m ? '결제 내역 없음' : !r ? '리포트 없음' : (mq === rq ? (cd ? '색상만 다름' : '일치') : '수량 다름'), 비고: MPOS_NOTES[d] || '' }; });
    // 월별 × 색상별 MPOS 승인 수량 (전 기간)
    const MC = ['제트 블랙', '네이비 블루', '로즈 골드', '루나 실버'];
    const mrows = [...group(M, r => r.일자.slice(0, 7))].map(([m, g]) => { const o = { 월: parseInt(m.slice(5)) + '월', 합계: sum(g, r => r.수량), 건수: sum(g, r => r.건수) }; MC.forEach(c => o[c] = sum(g, r => (r.색상 || {})[c] || 0)); return o; }).sort((a, b) => parseInt(a.월) - parseInt(b.월));
    const mt = { 월: '합계', 합계: sum(mrows, r => r.합계), 건수: sum(mrows, r => r.건수) }; MC.forEach(c => mt[c] = sum(mrows, r => r[c]));
    const mtot = mt.합계 || 1; MC.forEach(c => mt[c + ' %'] = r1(mt[c] / mtot * 100));
    const mp = { 월: '비중 %', 합계: 100, 건수: null }; MC.forEach(c => mp[c] = r1(mt[c] / mtot * 100));
    dash.set('x_mpos_color_month', mrows.concat([mt, mp]));
    dash.set('x_mpos_color_chart', mrows);
    dash.set('x_mpos_color_tot', MC.map(c => ({ 색상: c, 판매: mt[c], 비중: r1(mt[c] / mtot * 100) })));
    dash.set('x_mpos_daily', rows.filter(r => dayOk(r.일자)).reverse());
    const both = rows.filter(r => r.차이 != null);
    dash.set('x_mpos_sum', [{ 일수: both.length, 일치: both.filter(r => r.차이 === 0 && r.상태 === '일치').length, 수량다름: both.filter(r => r.차이 !== 0).length, 색상만: both.filter(r => r.상태 === '색상만 다름').length, MPOS수량: sum(both, r => r.MPOS수량), 리포트수량: sum(both, r => r.리포트수량), 차이: sum(both, r => r.차이), 취소: sum(rows, r => r.취소), 한쪽만: rows.length - both.length }]);
    dash.set('x_mpos_month', [...group(rows, r => r.월)].map(([m, g]) => { const b = g.filter(r => r.차이 != null); return { 월: parseInt(m.slice(5)) + '월', 일수: b.length, MPOS수량: sum(b, r => r.MPOS수량), 리포트수량: sum(b, r => r.리포트수량), 차이: sum(b, r => r.차이), 수량다름일: b.filter(r => r.차이 !== 0).length, 색상다름일: b.filter(r => r.상태 === '색상만 다름').length, 취소: sum(g, r => r.취소) }; }).sort((a, b) => parseInt(a.월) - parseInt(b.월)));
  }

  function compare() {
    const years = [...new Set(D.daily.map(r => r.연도))].sort(); if (years.length < 2) { $('cmp-range').textContent = '비교할 작년 자료가 없습니다.'; return; }
    const cur = years[years.length - 1], prev = years[years.length - 2];
    const mm = r => r.일자.slice(5, 7);
    const monthOk = r => !F.month || mm(r) === F.month.slice(5, 7);
    const Sc = D.sales.filter(r => r.연도 === cur && monthOk(r) && matchBK(r)), Sp = D.sales.filter(r => r.연도 === prev && monthOk(r) && matchBK(r));
    const Tc = D.stores.filter(r => r.연도 === cur && monthOk(r) && matchBK(r)), Tp = D.stores.filter(r => r.연도 === prev && monthOk(r) && matchBK(r));
    const Dc = D.daily.filter(r => r.연도 === cur && monthOk(r)), Dp = D.daily.filter(r => r.연도 === prev && monthOk(r));
    const both = [...new Set(Sc.map(mm))].filter(m => Sp.some(r => mm(r) === m)).sort();
    $('cmp-range').textContent = both.length ? '비교 달: ' + both.map(m => parseInt(m) + '월').join(', ') : '겹치는 달이 없습니다.';
    const inB = r => both.includes(mm(r));
    const a = summary(Sc.filter(inB), Tc.filter(inB), Dc.filter(inB)), b = summary(Sp.filter(inB), Tp.filter(inB), Dp.filter(inB));
    dash.set('k_kpi', [{ 올해판매: a.판매, 작년판매: b.판매, 판매증감: chg(a.판매, b.판매), 올해일평균: a.일평균, 작년일평균: b.일평균, 올해점포일당: a.점포일당, 작년점포일당: b.점포일당, 올해전환율: a.전환율, 작년전환율: b.전환율 }]);
    const allM = [...new Set(Sc.map(mm).concat(Sp.map(mm)))].sort();
    const rows = allM.map(m => { const x = summary(Sc.filter(r => mm(r) === m), Tc.filter(r => mm(r) === m), Dc.filter(r => mm(r) === m)), y = summary(Sp.filter(r => mm(r) === m), Tp.filter(r => mm(r) === m), Dp.filter(r => mm(r) === m));
      const hx = x.판매 > 0, hy = y.판매 > 0; return { 월: parseInt(m) + '월', 올해판매: hx ? x.판매 : null, 작년판매: hy ? y.판매 : null, 증감: (hx && hy) ? chg(x.판매, y.판매) : null, 올해일수: hx ? x.일수 : null, 작년일수: hy ? y.일수 : null, 올해일평균: x.일평균, 작년일평균: y.일평균, 올해점포일당: x.점포일당, 작년점포일당: y.점포일당, 올해전환율: x.전환율, 작년전환율: y.전환율 }; });
    dash.set('k_month', rows);
    const l1 = [], l2 = []; rows.forEach(r => { l1.push({ 월: r.월, 연도: '올해', 값: r.올해판매 }); l1.push({ 월: r.월, 연도: '작년', 값: r.작년판매 }); l2.push({ 월: r.월, 연도: '올해', 값: r.올해점포일당 }); l2.push({ 월: r.월, 연도: '작년', 값: r.작년점포일당 }); }); dash.set('k_line', l1); dash.set('k_line2', l2);
    const Rb = Sc.filter(inB), Pb = Sp.filter(inB);
    const specs = [['k_brand', '브랜드 비중', '브랜드', r => r.브랜드], ['k_kind', '점포 구분 비중', '구분', r => r.구분], ['k_route', '판매 경로 비중', '경로', r => r.경로], ['k_color', '색상 비중', '색상', r => r.색상], ['k_hour', '시간대 비중', '시간대', r => r.시 != null && r.시 >= 9 && r.시 <= 19 ? r.시 + '시' : null], ['k_wday', '요일 비중', '요일', r => r.요일]];
    const box = $('k-shares');
    if (!box.children.length) box.innerHTML = specs.map(([id, title, label]) => `<div class="card"><h3>${title}</h3><div class="tw"><table data-source="${id}"><thead><tr><th data-field="항목">${label}</th><th class="n" data-field="올해">올해</th><th class="n" data-field="올해비중">비중 %</th><th class="n" data-field="작년">작년</th><th class="n" data-field="작년비중">비중 %</th><th class="n" data-field="차이">차이 p</th></tr></thead><tbody data-draw="tbl" data-cols="항목,올해,올해비중,작년,작년비중,차이" data-fmts=",,.1f,,.1f,+.1f"></tbody></table></div></div>`).join('');
    specs.forEach(([id, , , kf]) => { const ra = Rb.filter(r => kf(r) != null), rb = Pb.filter(r => kf(r) != null); const ga = group(ra, kf), gb = group(rb, kf), ta = sum(ra, r => r.수량), tb = sum(rb, r => r.수량);
      const keys = [...new Set([...ga.keys(), ...gb.keys()])].sort((x, y) => sum(ga.get(y) || [], r => r.수량) - sum(ga.get(x) || [], r => r.수량));
      dash.set(id, keys.map(k => { const va = sum(ga.get(k) || [], r => r.수량), vb = sum(gb.get(k) || [], r => r.수량), pa = pct(va, ta), pb = pct(vb, tb); return { 항목: k, 올해: va, 올해비중: pa, 작년: vb, 작년비중: pb, 차이: (pa != null && pb != null) ? r1(pa - pb) : null }; })); });
  }

  // ---------- 재고 관리 하위 탭 (h2 단위로 절을 나눠 하나씩 본다) ----------
  function setupSubTabs() { subTabs('p-inventory', '디바이스', 'inv-sub'); subTabs('p-funnel', '퍼널', 'fn-sub-tab'); }
  function subTabs(panelId, firstName, key) {   // 패널 안을 h2 단위로 나눠 하위 탭으로 보여 준다 (h2 앞 내용은 firstName 탭)
    const panel = document.getElementById(panelId); if (!panel || panel.dataset.subs) return; panel.dataset.subs = '1';
    const kids = [...panel.children]; const groups = [{ name: firstName, els: [] }];
    kids.forEach(el => { if (el.tagName === 'H2') groups.push({ name: el.textContent.replace(/\s*\(.*\)\s*$/, '').trim(), els: [el] }); else groups[groups.length - 1].els.push(el); });
    const bar = document.createElement('div'); bar.className = 'subtabs'; panel.prepend(bar);
    groups.forEach((g, i) => { const w = document.createElement('div'); w.className = 'sub'; w.dataset.sub = String(i); g.els.forEach(e => w.appendChild(e)); panel.appendChild(w);
      const b = document.createElement('button'); b.type = 'button'; b.textContent = g.name; b.dataset.sub = String(i); b.addEventListener('click', () => showSub(i)); bar.appendChild(b); });
    function showSub(i) { panel.querySelectorAll('.sub').forEach(w => { w.hidden = w.dataset.sub !== String(i); }); bar.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.sub === String(i))); try { localStorage.setItem(key, String(i)); } catch (e) {} dash.render(); }
    let saved = 0; try { saved = +localStorage.getItem(key) || 0; } catch (e) {} showSub(Math.min(saved, groups.length - 1));
  }

  // ---------- 화면 전환 ----------

  // ---------- 1인 근무 분석 (solo.json: 보고용 리포트만 사용, 필터 무관) ----------
  function soloPanel() {
    const M = D.solo || []; if (!M.length) { $('so-note').textContent = '1인 근무 표시가 있는 달의 자료가 없습니다.'; return; }
    const m = M.find(o => o.월 === F.month) || [...M].reverse().find(o => (o.일별 || []).filter(r => (r['1인운영'] || 0) + (r['2인운영'] || 0) > 0).length >= 5) || M[M.length - 1];   // 월 필터 없으면 운영 5일 이상 쌓인 가장 최근 달
    const md = s => s ? s.slice(5).replace('-', '/') : '';
    const h = v => v == null ? '—' : (Math.floor(v) + '시 ' + String(Math.round((v % 1) * 60)).padStart(2, '0') + '분');
    $('so-month').textContent = mlabel(m.월); $('so-win').textContent = md(m.비교시작) + '~' + md(m.비교끝);
    const ld = m.팀연결날 || [];
    $('so-range').textContent = md(m.비교시작) + '~' + md(m.비교끝) + ' (' + m.비교일수 + '일) 비교. ' + (ld.length ? '판매 데이터 탭에 팀 번호가 없는 ' + md(ld[0]) + '~' + md(ld[ld.length - 1]) + '은 프로그램 진행 완료 점포 탭(스케줄 순서, 이동 점포는 바로 아래 줄)으로 팀을 이었습니다. ' : '') + (m.팀없는날.length ? '점포로도 팀을 못 찾은 판매 줄이 ' + m.팀없는날.map(md).join('·') + '에 조금 있어 합계가 주간 전체보다 몇 대 적습니다. ' : '') + '야간 제외. 1인 팀은 ' + m.일인팀수 + '개 팀입니다.';
    const one = m.전체.find(x => x.유형 === '1인') || {}, two = m.전체.find(x => x.유형 === '2인') || {};
    const f2 = v => v == null ? '—' : d3.format('.2f')(v), f1 = v => v == null ? '—' : d3.format('.1f')(v);
    const pm = (m.시간대별 || []).filter(r => r.시 >= 13); const pmOne = sum(pm, r => r.일인비중), pmTwo = sum(pm, r => r.이인비중);
    const tot = (m.배정['1인'] || 0) + (m.배정['2인'] || 0); $('so-k3').textContent = d3.format(',')(m.배정['1인'] || 0); $('so-k3b').textContent = tot ? f1((m.배정['1인'] || 0) / tot * 100) : '—'; $('so-k3c').textContent = m.일인팀수;
    const kp = (label, x, pmv) => ({ 구분: label, 운영팀수: x.운영팀수, 활동일: x.활동일, 운영: x.운영, 판매: x.판매, 운영당판매: x.운영당판매, 운영인당: x.운영인당, 판매발생비율: x.판매발생비율, 오대이상: x.오대이상, 회원가입율: x.회원가입율, 카카오율: x.카카오율, 복수구매: x.복수구매, 오후비중: pmv, 마지막판매: h(x.마지막판매) });
    const ratio = (a, b) => (a != null && b) ? Math.round(a / b * 100) + '%' : '—';
    dash.set('so_kpi', [kp('1인 팀', one, pmOne), kp('2인 팀', two, pmTwo), { 구분: '1인 ÷ 2인', 운영팀수: ratio(one.운영팀수, two.운영팀수), 활동일: ratio(one.활동일, two.활동일), 운영: ratio(one.운영, two.운영), 판매: ratio(one.판매, two.판매), 운영당판매: ratio(one.운영당판매, two.운영당판매), 운영인당: ratio(one.운영인당, two.운영인당), 판매발생비율: ratio(one.판매발생비율, two.판매발생비율), 오대이상: ratio(one.오대이상, two.오대이상), 회원가입율: ratio(one.회원가입율, two.회원가입율), 카카오율: ratio(one.카카오율, two.카카오율), 복수구매: ratio(one.복수구매, two.복수구매), 오후비중: ratio(pmOne, pmTwo), 마지막판매: '' }]);
    const rows = [['배정 팀·일 (스케줄)', '배정', v => d3.format(',')(v)], ['운영 팀·일 (판매 데이터에 기록)', '운영', v => d3.format(',')(v)], ['배정 중 운영 %', '운영비율', f1], ['판매 발생 팀·일', '판매발생', v => d3.format(',')(v)], ['운영 중 판매 발생 %', '판매발생비율', f1], ['판매 합계 (대)', '판매', v => d3.format(',')(v)], ['운영 팀·일당 판매', '운영당판매', f2], ['운영 인당 판매', '운영인당', f2],
      ['배정 팀·일당 판매', '배정당판매', f2], ['판매 발생 팀·일당 판매', '발생당판매', f2], ['인당 판매 (배정 기준)', '인당배정', f2], ['인당 판매 (판매 발생 기준)', '인당발생', f2], ['중앙값 (판매 발생)', '중앙값', f1],
      ['3대 이상 비율 % (판매 발생)', '삼대이상', f1], ['5대 이상 비율 % (판매 발생)', '오대이상', f1], ['하루 최대 (대)', '최대', v => String(v)], ['MPOS 현장 결제 비중 %', 'MPOS비중', f1], ['회원가입 완료 % (기재 건)', '회원가입율', f1], ['카카오 친구추가 % (기재 건)', '카카오율', f1],
      ['회원가입 항목 기재 비율 %', '기재비율', f1], ['복수 구매 건 비율 %', '복수구매', f1], ['기프트카드 / 판매 1대', '기프트', f2], ['프런트 패널 / 판매 1대', '패널', f2], ['흡연구역 판매 비중 %', '흡연구역비중', f1],
      ['활동 시작 (판매 발생 팀·일)', '활동시작', h], ['활동 종료', '활동종료', h], ['활동 시간 (시간)', '활동시간', f1], ['첫 판매', '첫판매', h], ['마지막 판매', '마지막판매', h]];
    dash.set('so_main', rows.map(([k, f, fmt]) => ({ 지표: k, '1인': one[f] == null ? '—' : fmt(one[f]), '2인': two[f] == null ? '—' : fmt(two[f]) })));
    dash.set('so_calc', m.인력환산 || []); dash.set('so_ci', m.신뢰구간 || []);
    dash.set('so_dist', m.분포 || []);
    dash.set('so_week', (m.주차별 || []).map(r => ({ 주차: r.주차 + '주', '1인배정': r['1인배정'], '1인평균': r['1인평균'], '2인배정': r['2인배정'], '2인평균': r['2인평균'], 비율: r['2인평균'] ? r['1인평균'] / r['2인평균'] * 100 : null })));
    dash.set('so_day', (m.일별 || []).filter(r => r.일자 >= m.비교시작).map(r => ({ 일자: r.일자, '1인배정': r['1인배정'], '1인판매': r['1인판매'], '1인평균': r['1인평균'], '2인배정': r['2인배정'], '2인판매': r['2인판매'], '2인평균': r['2인평균'] })).reverse());
    const seg = []; (m.요일별 || []).forEach(r => seg.push({ 구분: '요일', 항목: r.요일, ...r })); (m.지점별 || []).forEach(r => seg.push({ 구분: '지점', 항목: r.지점, ...r })); (m.신규기존 || []).forEach(r => seg.push({ 구분: '시작점포', 항목: r.구분 + ' 점포', ...r }));
    dash.set('so_seg', seg.map(r => ({ 구분: r.구분, 항목: r.항목, '1인배정': r['1인배정'], '1인평균': r['1인평균'], '2인배정': r['2인배정'], '2인평균': r['2인평균'], '2인인당': r['2인인당'] })));
    dash.set('so_hour', m.시간대별 || []);
    const sh = []; (m.점포유형 || []).forEach(r => sh.push({ 구분: '점포 유형', 항목: r.구분, 일인: r.일인, 이인: r.이인 })); (m.브랜드 || []).forEach(r => sh.push({ 구분: '브랜드', 항목: r.브랜드, 일인: r.일인, 이인: r.이인 })); (m.색상 || []).forEach(r => sh.push({ 구분: '색상', 항목: r.색상, 일인: r.일인, 이인: r.이인 }));
    dash.set('so_share', sh); dash.set('so_rank', m.팀순위 || []);
  }

  // ---------- 야간 운영 (night.json: 보고용 리포트 판매 데이터의 주간/야간 열, 필터 무관) ----------
  function nightPanel() {
    const M = D.night || []; if (!M.length) { $('ni-note').textContent = '야간 판매가 있는 달의 자료가 없습니다.'; return; }
    const m = M.find(o => o.월 === F.month) || [...M].reverse().find(o => ((o.야간 || {}).일수 || 0) >= 5) || M[M.length - 1]; const N = m.야간, Dd = m.주간;   // 월 필터 없으면 야간 5일 이상 쌓인 가장 최근 달
    const md = s => s ? s.slice(5).replace('-', '/') : '';
    const h = v => v == null ? '—' : (Math.floor(v) + '시 ' + String(Math.round((v % 1) * 60)).padStart(2, '0') + '분');
    const f2 = v => v == null ? '—' : d3.format('.2f')(v), f1 = v => v == null ? '—' : d3.format('.1f')(v), fi = v => v == null ? '—' : d3.format(',')(v);
    $('ni-month').textContent = mlabel(m.월); $('ni-range').textContent = '야간 운영은 ' + md(m.시작) + '~' + md(m.끝) + ' (' + N.일수 + '일, ' + h(N.활동시작) + '~' + h(N.활동종료) + ')이고, 주간 수치도 같은 날짜 범위만 셉니다.';
    $('ni-k1').textContent = fi(N.판매); $('ni-k1b').textContent = f1(m.야간비중); $('ni-k1c').textContent = f1(N.판매 / N.일수);
    $('ni-k2').textContent = f2(N.배정당판매); $('ni-k2b').textContent = f2(Dd.배정당판매); $('ni-k2c').textContent = fi(N.배정팀일); $('ni-k2d').textContent = f1(N.배정하루팀수);
    $('ni-k3').textContent = f2(N.배정시간당); $('ni-k3b').textContent = f2(Dd.배정시간당); $('ni-k3c').textContent = f1(N.활동시간); $('ni-k3d').textContent = f1(Dd.활동시간);
    $('ni-k4').textContent = f1(N.회원가입율); $('ni-k4b').textContent = f1(Dd.회원가입율); $('ni-k4c').textContent = f1(N.카카오율); $('ni-k4d').textContent = f1(Dd.카카오율);
    $('ni-k5').textContent = f1(N.복수구매); $('ni-k5b').textContent = f1(Dd.복수구매); $('ni-k5c').textContent = f2(N.기프트); $('ni-k5d').textContent = f2(Dd.기프트);
    const P = m.배정; $('ni-k6').textContent = P ? f1(P.판매발생비율) : '—'; $('ni-k6b').textContent = P ? fi(P.팀일) : '—'; $('ni-k6c').textContent = P ? f1(P.하루팀수) : '—'; $('ni-k6d').textContent = P ? f2(P.배정당판매) : '—';
    const rows = [['판매 합계 (대)', '판매', fi], ['판매 건수', '건수', fi], ['매출 (원)', '매출', fi], ['운영 일수', '일수', fi], ['배정 팀·일 (계획표·스케줄)', '배정팀일', fi], ['하루 배정 팀 수', '배정하루팀수', f1], ['배정 팀·일당 판매', '배정당판매', f2], ['배정 중 판매 발생 %', '배정판매발생', f1], ['배정 시간당 판매', '배정시간당', f2], ['배정 인당 판매 (2인 기준)', '배정인당', f2], ['운영 팀·일 (판매 데이터에 기록)', '운영팀일', fi], ['하루 운영 팀 수', '하루팀수', f1], ['운영 팀·일당 판매', '운영당판매', f2], ['운영 중 판매 발생 %', '운영중판매발생', f1], ['판매 발생 팀·일', '판매발생팀일', fi],
      ['팀·일당 판매', '팀일당판매', f2], ['인당 판매 (2인 기준)', '인당판매', f2], ['활동 시간 (시간)', '활동시간', f1], ['시간당 판매 (팀)', '시간당판매', f2], ['활동 시작', '활동시작', h], ['활동 종료', '활동종료', h], ['첫 판매', '첫판매', h], ['마지막 판매', '마지막판매', h],
      ['중앙값', '중앙값', f1], ['5대 이상 팀·일 %', '오대이상', f1], ['하루 최대 (대)', '최대', String], ['MPOS 현장 결제 비중 %', 'MPOS비중', f1], ['회원가입 완료 % (기재 건)', '회원가입율', f1], ['카카오 친구추가 % (기재 건)', '카카오율', f1], ['회원가입 항목 기재 비율 %', '기재비율', f1],
      ['복수 구매 건 비율 %', '복수구매', f1], ['기프트카드 / 판매 1대', '기프트', f2], ['프런트 패널 / 판매 1대', '패널', f2], ['흡연구역 판매 비중 %', '흡연구역비중', f1]];
    const NO_N = new Set(['운영팀일', '하루팀수', '운영당판매', '운영중판매발생']);   // 야간은 판매 0 팀·일 줄이 없어 '운영'이 곧 '판매 발생'과 같음 → 야간 칸은 비움
    const main = rows.map(([k, f, fmt]) => ({ 지표: k, 야간: NO_N.has(f) ? '— (판매 0 줄 없음, 배정 기준 참고)' : N[f] == null ? '—' : fmt(N[f]), 주간: Dd[f] == null ? '—' : fmt(Dd[f]) }));
    dash.set('ni_main', main);
    // 핵심 비교: 주간 / 야간 / 야간÷주간 (1인·2인 표와 같은 꼴)
    const KC = [['판매', '판매', fi], ['운영 팀', '운영팀수', fi], ['활동일', '일수', fi], ['하루 팀 수', '배정하루팀수', f1], ['배정 팀·일', '배정팀일', fi], ['배정 팀·일당 판매', '배정당판매', f2], ['배정 중 판매 발생 %', '배정판매발생', f1], ['시간당 판매', '배정시간당', f2], ['활동 시간', '활동시간', f1], ['판매 발생 팀·일당', '팀일당판매', f2], ['회원가입 %', '회원가입율', f1], ['카카오 %', '카카오율', f1], ['복수 구매 %', '복수구매', f1]];
    const nteam = (m.팀별 || []).length || null, dteam = Dd.운영팀수 || null; N.운영팀수 = N.운영팀수 || nteam;
    const kr = (lab, o) => { const row = { 구분: lab }; KC.forEach(([k, f, fmt]) => row[k] = o[f] == null ? '—' : fmt(o[f])); return row; };
    const ratio = { 구분: '야간 ÷ 주간' }; KC.forEach(([k, f]) => ratio[k] = (N[f] != null && Dd[f]) ? d3.format('.2f')(N[f] / Dd[f]) + '배' : '—');
    dash.set('ni_kpi', [kr('주간', Dd), kr('야간', N), ratio]);
    const MS = m.월전체 || {}; const tgD = D.targets[m.월] || null, tgN = D.nightTargets[m.월] || null, tgOf = { 주간: tgD, 야간: tgN, 합계: (tgD || tgN) ? (tgD || 0) + (tgN || 0) : null };
    const sp = (MS.표 || []).map(o => ({ 구분: o.구분, 기간: o.일수 + '일', 목표: tgOf[o.구분] ? fi(tgOf[o.구분]) : '—', 달성률: tgOf[o.구분] ? f1(o.판매 / tgOf[o.구분] * 100) + '%' : '—', 팀: o.팀수 == null ? '—' : fi(o.팀수) + '팀', '배정 팀·일': o.배정팀일 == null ? '—' : fi(o.배정팀일), 부스: fi(o.부스) + ' (' + fi(o.점포) + ' / ' + fi(o.흡연구역) + ')', '판매 발생 부스': fi(o.판매발생부스) + ' (' + f1(o.판매발생비율) + '%)', 판매: fi(o.판매), CVS: fi(o.CVS) + ' (' + f1(o.CVS비중) + '%)', MPOS: fi(o.MPOS) + ' (' + f1(100 - o.CVS비중) + '%)', '부스당 판매': f2(o.부스당판매), '배정 팀·일당': f2(o.배정당판매), '일평균 판매': f2(o.일평균판매) + ' (' + f2(o.일평균CVS) + ' / ' + f2(o.일평균MPOS) + ')', 회원가입: fi(o.회원가입) + ' (' + f1(o.회원가입율) + '%)', 카카오: fi(o.카카오) + ' (' + f1(o.카카오율) + '%)', 기프트카드: fi(o.기프트카드) }));
    dash.set('ni_split', sp); dash.set('ni_split_day', [...(MS.일별 || [])].reverse());
    const T = MS.표 || []; const g = (lab, k) => { const row = { 구분: lab }; T.forEach(o => row[o.구분] = fi(o[k])); return row; };
    dash.set('ni_split_spot', T.length ? [g('점포 (Near CVS)', '점포'), g('흡연구역 (Smoking Area)', '흡연구역'), g('합계', '부스')] : []);
    dash.set('ni_dow', m.요일별 || []); dash.set('ni_week', m.주차별 || []);
    const bd = m.배정일별 || {}; const nd = {}; (m.일별 || []).forEach(r => nd[r.일자] = r);
    const allDays = ((m.월전체 || {}).일별 || []).length ? (m.월전체.일별) : (m.일별 || []);   // 달 전체 날짜: 야간이 없던 날은 0
    dash.set('ni_day', allDays.map(a => { const r = nd[a.일자] || { 일자: a.일자, 야간판매: 0, 야간건수: 0, 야간팀: 0, 운영팀: 0, 야간팀당: 0, 주간판매: a.주간, 야간비중: 0 }; const p = bd[r.일자] ? bd[r.일자].배정 : 0; return { ...r, 배정: p, 배정당: p ? r.야간판매 / p : 0 }; }).reverse()); dash.set('ni_hour', m.시간대별 || []);
    const pl = []; (m.배정지점별 || []).forEach(r => pl.push({ 구분: '지점', 항목: r.지점, ...r })); (m.배정신규기존 || []).forEach(r => pl.push({ 구분: '시작점포', 항목: r.구분 + ' 점포', ...r })); dash.set('ni_plan', pl);
    const sh = []; (m.점포유형 || []).forEach(r => sh.push({ 구분: '점포 유형', 항목: r.구분, 야간: r.야간, 야간비중: r.야간비중, 주간: r.주간, 주간비중: r.주간비중 })); (m.브랜드 || []).forEach(r => sh.push({ 구분: '브랜드', 항목: r.브랜드, 야간: r.야간, 야간비중: r.야간비중, 주간: r.주간, 주간비중: r.주간비중 })); (m.색상 || []).forEach(r => sh.push({ 구분: '색상', 항목: r.색상, 야간: r.야간, 야간비중: r.야간비중, 주간: r.주간, 주간비중: r.주간비중 })); (m.경로 || []).forEach(r => sh.push({ 구분: '판매 경로', 항목: r.경로, 야간: r.야간, 야간비중: r.야간비중, 주간: r.주간, 주간비중: r.주간비중 }));
    dash.set('ni_share', sh); dash.set('ni_team', (m.배정팀별 || m.팀별 || []).map(r => ({ ...r, 운영일: (m.팀별 || []).find(x => x.팀번호 === r.팀번호)?.운영일 }))); dash.set('ni_store', m.점포상위 || []); const bds = {}; (m.배정분포 || []).forEach(r => bds[r.판매] = r.야간); dash.set('ni_dist', (m.분포 || []).map(r => ({ ...r, 배정: bds[r.판매] })));
  }
  function showPanel() {
    const id = (location.hash || '#overview').slice(1);
    const a = document.querySelector('#tabs a[href="#' + id + '"]') || document.querySelector('#tabs a');
    document.querySelectorAll('.pl .panel').forEach(p => { p.hidden = p.id !== a.dataset.panel; });
    document.querySelectorAll('#tabs a').forEach(x => x.classList.toggle('on', x === a));
    $('page-title').textContent = a.dataset.title; window.scrollTo(0, 0); dash.render();
  }
  addEventListener('hashchange', showPanel);

  load().then(() => { buildBar(); soloPanel(); nightPanel(); apply(); setupSubTabs(); showPanel(); }).catch(e => { console.error(e); $('badge').textContent = '자료를 읽지 못했습니다'; });
})();
