# -*- coding: utf-8 -*-
"""야간 운영 분석 → docs/data/night.json
출처: 보고용 데일리 리포트의 판매 데이터 탭(주간/야간 열)만. 야간 배정표가 리포트에 없어 "판매 발생 팀·일" 기준으로 집계하고,
같은 날짜 범위의 주간과 나란히 비교한다. 이름은 옮기지 않는다. convert.py 가 끝에서 함께 실행한다.
"""
import os, re, glob, json, warnings
import numpy as np, pandas as pd
warnings.filterwarnings("ignore")
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "docs", "data", "night.json")
BASE = r"C:\Users\VRID\OneDrive\Desktop\2026 Ploom Project\D2C\데일리 리포트\보고용"
PLAN = r"C:\Users\VRID\OneDrive\Desktop\2026 Ploom Project\D2C\야간 에이전트"   # "… Night Visit Plan_MMDD.xlsx" 의 야간 세일즈 스케줄 탭 (시간 = NIGHT 행만)
def night_plan(month):
    """달(YYYY-MM)의 야간 배정 팀·일 (일자, 팀번호, 지점, 신규, 일인). 파일이 없으면 None."""
    fs = [f for f in glob.glob(os.path.join(PLAN, "*Night*Visit Plan*.xlsx")) if not os.path.basename(f).startswith("~$")]
    rows = []
    for f in fs:
        try:
            for sh in pd.ExcelFile(f).sheet_names:
                if "스케줄" not in sh: continue
                sc = pd.read_excel(f, sheet_name=sh, header=0); sc.columns = [str(c).strip() for c in sc.columns]
                if "시간" not in sc.columns or "날짜" not in sc.columns: continue
                sc = sc[sc["시간"].astype(str).str.upper().str.contains("NIGHT|야간")].copy()
                sc["일자"] = sc["날짜"].map(kd); sc["팀번호"] = sc["팀"].map(tnum)
                sc = sc[sc.일자.notna() & sc.팀번호.notna() & (sc.일자.str[:7] == month)]
                if not len(sc): continue
                sc["지점"] = sc["지점"].astype(str).str.strip().str.title() if "지점" in sc.columns else None
                sc["신규"] = sc["구분"] if "구분" in sc.columns else None
                sc["일인"] = sc["비고"].astype(str).str.contains("1인") if "비고" in sc.columns else False
                rows.append(sc[["일자", "팀번호", "지점", "신규", "일인"]].drop_duplicates(["일자", "팀번호"]))
        except Exception as e:
            print("  night plan 건너뜀", os.path.basename(f), e)
    if not rows: return None
    pl = pd.concat(rows).drop_duplicates(["일자", "팀번호"]); pl["팀번호"] = pl.팀번호.astype(int); return pl
def kd(v):
    if isinstance(v, pd.Timestamp): return v.strftime("%Y-%m-%d")
    m = re.match(r"(\d{4})[.\-/]\s*(\d{1,2})[.\-/]\s*(\d{1,2})", str(v)); return f"{m.group(1)}-{int(m.group(2)):02d}-{int(m.group(3)):02d}" if m else None
def tnum(v): m = re.search(r"\d+", str(v)); return int(m.group()) if m else None
def hr(v):
    s = str(v)
    if ":" in s:
        h, m = s.split(":")[:2]; return int(h) + int(m) / 60
    return getattr(v, "hour", np.nan)
def r(x, n=2):
    try: return None if x is None or np.isnan(x) else round(float(x), n)
    except Exception: return x
def recs(df): return json.loads(df.to_json(orient="records", force_ascii=False))

TEAM_FIX = {("2026-11-25", 41): 13}
def one_month(f):
    if "판매 데이터" not in pd.ExcelFile(f).sheet_names: return None
    sa = pd.read_excel(f, sheet_name="판매 데이터", header=0); sa.columns = [str(c).strip() for c in sa.columns]
    col = lambda *names: next((c for c in sa.columns if any(re.search(p, c) for p in names)), None)
    C = dict(date=col(r"^Date$", r"^날짜$"), team=col(r"Team ID", r"^팀"), shift=col(r"주간\s*/\s*야간", r"Day\s*/\s*Night", r"운영 구분"), time=col(r"Sales Time", r"판매 시간"), stype=col(r"Store Type", r"점포 구분"),
             chain=col(r"Store Chain", r"점포 타입"), store=col(r"Store Name", r"^점포명"), method=col(r"Transaction", r"판매 경로"), color=col(r"Device Color", r"디바이스 컬러"), qty=col(r"^Sales Qty", r"판매 수량"),
             price=col(r"Selling Price"), member=col(r"^Membership", r"회원가입"), kakao=col(r"Kakao", r"카카오"), gift=col(r"Gift Card", r"기프트카드"), panel=col(r"Front Panel Qty", r"프런트 패널 (지급 )?수량"),
             remarks=col(r"^Remarks$"), ast=col(r"Activity Start", r"활동 시작"), aen=col(r"Activity End", r"활동 종료"))
    if not C["shift"]: return None
    sa["일자"] = sa[C["date"]].map(kd); sa = sa[sa.일자.notna()].copy()
    sa["야간"] = sa[C["shift"]].astype(str).str.contains("야간|Night", case=False)
    if not sa.야간.any(): return None
    sa["팀번호"] = sa[C["team"]].map(tnum) if C["team"] else None
    # 팀 번호 정정 (일자, 적힌 번호) → 배정표의 팀. 11/25 마포에이스점 야간 3건(18:37~19:23)이 주간 번호 "41팀"으로 적혀 있는데, 그날 그 점포 야간 배정은 13팀.
    for (d0, bad), good in TEAM_FIX.items():
        sa.loc[sa.야간 & (sa.일자 == d0) & (sa.팀번호 == bad), "팀번호"] = good
    sa["수량"] = pd.to_numeric(sa[C["qty"]], errors="coerce").fillna(0)   # 수량이 빈 줄 = 판매 없이 활동만 한 팀·일
    sa["건"] = sa.수량 > 0
    sa["MPOS"] = sa[C["method"]].astype(str).str.contains("MPOS")
    mem = sa[C["member"]].astype(str); sa["회원"] = mem.str.contains("완료") & ~mem.str.contains("미완료"); sa["회원응답"] = mem.str.contains("완료")
    kk = sa[C["kakao"]].astype(str); sa["카카오"] = kk.str.contains("완료") & ~kk.str.contains("미완료"); sa["카카오응답"] = kk.str.contains("완료")
    sa["기프트"] = pd.to_numeric(sa[C["gift"]], errors="coerce").fillna(0) if C["gift"] else 0
    def pq(v):
        t = str(v)
        if t in ("nan", "-", ""): return 0
        return sum((pd.to_numeric(x.strip(), errors="coerce") or 0) for x in t.split("/"))
    sa["패널"] = sa[C["panel"]].map(pq) if C["panel"] else 0
    sa["복수"] = sa[C["remarks"]].astype(str).str.contains(r"1인 [2-9]개") if C["remarks"] else False
    sa["시"] = sa[C["time"]].map(lambda v: int(hr(v)) if pd.notna(hr(v)) else np.nan)
    sa["활동시작"] = sa[C["ast"]].map(hr) if C["ast"] else np.nan; sa["활동종료"] = sa[C["aen"]].map(hr) if C["aen"] else np.nan
    sa["흡연구역"] = sa[C["stype"]].astype(str).str.contains("흡연") & sa.건
    sa.loc[~sa.건, "시"] = np.nan
    sa["매출"] = pd.to_numeric(sa[C["price"]], errors="coerce").fillna(0) if C["price"] else 0
    N = sa[sa.야간].copy(); days = sorted(N.일자.unique()); start, end = days[0], days[-1]
    D = sa[(~sa.야간) & (sa.일자 >= start) & (sa.일자 <= end)].copy()
    def td(df):
        df = df[df.팀번호.notna()] if df.팀번호.notna().any() else df
        return df.groupby(["일자", "팀번호"]).agg(판매=("수량", "sum"), 건수=("건", "sum"), 활동시작=("활동시작", "min"), 활동종료=("활동종료", "max"), 첫판매=("시", "min"), 마지막판매=("시", "max")).reset_index()
    tn, tdd = td(N), td(D)
    pl = night_plan(start[:7]); pl = pl[(pl.일자 >= start) & (pl.일자 <= end)] if pl is not None else None
    def day_plan():
        """주간 배정 팀·일 (convert.py 가 만든 docs/data/schedule.json 의 스케줄 탭, 같은 날짜 범위)"""
        try:
            s = json.load(open(os.path.join(ROOT, "docs", "data", "schedule.json"), encoding="utf-8")); dd = s["dict"]; ci = {c: i for i, c in enumerate(s["cols"])}
            dec = lambda c, v: dd[c][v] if isinstance(dd.get(c), list) and isinstance(v, int) else v
            seen = set()
            for rr in s["rows"]:
                d0 = dec("일자", rr[ci["일자"]]); tm = dec("팀", rr[ci["팀"]])
                if tm and start <= str(d0) <= end: seen.add((d0, tm))
            return len(seen) or None
        except Exception as e:
            print("  day plan 건너뜀", e); return None
    def summ(df, t, plan=None):
        ts = t[t.판매 > 0]; s = len(ts); op = len(t); hrs = (t.활동종료 - t.활동시작).mean()
        # 배정 기준(판매 0 팀·일 포함, 주간·야간 같은 잣대): 주간은 스케줄 탭 배정 팀·일, 야간은 야간 방문 계획표 배정 팀·일. 없으면 운영 팀·일.
        pz = int(plan) if plan else int(op); pd_ = df.수량.sum() / max(pz, 1)
        return {"배정팀일": pz, "배정하루팀수": r(pz / max(df.일자.nunique(), 1), 1), "배정당판매": r(pd_), "배정판매발생": r(s / max(pz, 1) * 100, 1), "배정시간당": r(pd_ / hrs) if hrs else None, "배정인당": r(pd_ / 2),
                "판매": int(df.수량.sum()), "건수": int(df.건.sum()), "매출": int(df.매출.sum()), "일수": int(df.일자.nunique()), "운영팀일": int(op), "운영팀수": int(t.팀번호.nunique()) if "팀번호" in t.columns else None, "운영당판매": r(df.수량.sum() / max(op, 1)), "운영중판매발생": r(s / max(op, 1) * 100, 1), "판매발생팀일": int(s), "하루팀수": r(op / max(df.일자.nunique(), 1), 1),
                "팀일당판매": r(df.수량.sum() / max(s, 1)), "인당판매": r(df.수량.sum() / max(s, 1) / 2), "활동시간": r(hrs), "시간당판매": r(df.수량.sum() / max(s, 1) / hrs) if hrs else None,
                "활동시작": r(t.활동시작.mean()), "활동종료": r(t.활동종료.mean()), "첫판매": r(t.첫판매.mean()), "마지막판매": r(t.마지막판매.mean()),
                "오대이상": r((ts.판매 >= 5).mean() * 100, 1) if s else None, "최대": int(t.판매.max()) if op else 0, "중앙값": r(ts.판매.median(), 1) if s else None,
                "MPOS비중": r(df.MPOS.sum() / max(df.건.sum(), 1) * 100, 1), "회원가입율": r(df.회원.sum() / max(df.회원응답.sum(), 1) * 100, 1), "카카오율": r(df.카카오.sum() / max(df.카카오응답.sum(), 1) * 100, 1), "기재비율": r(df.회원응답.sum() / max(df.건.sum(), 1) * 100, 1),
                "복수구매": r(df.복수.sum() / max(df.건.sum(), 1) * 100, 1), "기프트": r(df.기프트.sum() / max(df.수량.sum(), 1)), "패널": r(df.패널.sum() / max(df.수량.sum(), 1)), "흡연구역비중": r(df.흡연구역.sum() / max(df.건.sum(), 1) * 100, 1)}
    out = {"월": start[:7], "파일": os.path.basename(f), "시작": start, "끝": end, "야간": summ(N, tn, len(pl) if pl is not None else None), "주간": summ(D, tdd, day_plan()), "야간비중": r(N.수량.sum() / max(sa[(sa.일자 >= start) & (sa.일자 <= end)].수량.sum(), 1) * 100, 1)}
    if pl is not None:
        td0 = pl.merge(tn[["일자", "팀번호", "판매"]], on=["일자", "팀번호"], how="left"); td0["판매"] = td0.판매.fillna(0)
        unplanned = tn.merge(pl[["일자", "팀번호"]], on=["일자", "팀번호"], how="left", indicator=True); unplanned = unplanned[unplanned._merge == "left_only"]
        out["배정"] = {"팀일": int(len(pl)), "팀수": int(pl.팀번호.nunique()), "하루팀수": r(len(pl) / max(pl.일자.nunique(), 1), 1), "판매발생": int((td0.판매 > 0).sum()), "판매발생비율": r((td0.판매 > 0).mean() * 100, 1),
                     "배정당판매": r(td0.판매.mean()), "배정인당": r(td0.판매.mean() / 2), "일인팀일": int(pl.일인.sum()), "배정표밖판매팀일": int(len(unplanned)), "배정표밖판매": int(unplanned.판매.sum())}
        def seg(key, label):
            o = []
            for k, g in td0.groupby(key):
                o.append({label: str(k), "배정": int(len(g)), "판매발생": int((g.판매 > 0).sum()), "판매발생비율": r((g.판매 > 0).mean() * 100, 1), "판매": int(g.판매.sum()), "배정당판매": r(g.판매.mean())})
            return o
        out["배정지점별"] = seg("지점", "지점"); out["배정신규기존"] = seg("신규", "구분")
        bd = td0.groupby("일자").agg(배정=("판매", "size"), 판매발생=("판매", lambda x: int((x > 0).sum()))).reset_index(); out["배정일별"] = {rr.일자: {"배정": int(rr.배정), "판매발생": int(rr.판매발생)} for rr in bd.itertuples()}
        tb = td0.groupby("팀번호").agg(배정일=("판매", "size"), 판매발생일=("판매", lambda x: int((x > 0).sum())), 판매=("판매", "sum"), 배정당=("판매", "mean"), 최대=("판매", "max"), 지점=("지점", "first")).round(2).reset_index().sort_values("판매", ascending=False)
        tb["팀번호"] = tb.팀번호.astype(int); out["배정팀별"] = recs(tb)
        # 분포(배정 기준, 0 포함)
        dn0 = (pd.cut(td0.판매, bins=[-1, 0, 1, 2, 3, 4, 5, 7, 9, 999], labels=["0", "1", "2", "3", "4", "5", "6~7", "8~9", "10+"]).value_counts(normalize=True).sort_index() * 100).round(1)
        out["배정분포"] = [{"판매": k, "야간": r(dn0.get(k, 0), 1)} for k in ["0", "1", "2", "3", "4", "5", "6~7", "8~9", "10+"]]
    # 일별: 야간 판매·팀 수·팀당, 주간 판매
    nd = N.groupby("일자").agg(야간판매=("수량", "sum"), 야간건수=("건", "sum")).join(tn[tn.판매 > 0].groupby("일자").size().rename("야간팀")).join(tn.groupby("일자").size().rename("운영팀")).join(D.groupby("일자").수량.sum().rename("주간판매")).fillna(0)
    nd["야간팀당"] = (nd.야간판매 / nd.야간팀.replace(0, np.nan)).round(2); nd["야간비중"] = (nd.야간판매 / (nd.야간판매 + nd.주간판매) * 100).round(1)
    out["일별"] = [{"일자": i, **{k: (r(v) if isinstance(v, float) else int(v)) for k, v in row.items()}} for i, row in nd.iterrows()]
    hb = N.groupby("시").수량.sum(); hd = D.groupby("시").수량.sum(); sn, sd = max((tn.판매 > 0).sum(), 1), max((tdd.판매 > 0).sum(), 1)
    out["시간대별"] = [{"시": int(i), "판매": int(hb.get(i, 0)), "비중": r(hb.get(i, 0) / max(hb.sum(), 1) * 100, 1), "팀일당": r(hb.get(i, 0) / sn, 2), "주간판매": int(hd.get(i, 0)), "주간비중": r(hd.get(i, 0) / max(hd.sum(), 1) * 100, 1), "주간팀일당": r(hd.get(i, 0) / sd, 2)}
                     for i in sorted(set(hb.index) | set(hd.index)) if not np.isnan(i)]
    # 요일별·주차별: 판매, 판매 발생 팀·일, 팀·일당 (주간은 같은 날짜 범위)
    def by(df, t, keyf, label, order=None):
        a = df.groupby(df.일자.map(keyf)).수량.sum(); ta = t[t.판매 > 0].groupby(t.일자.map(keyf)).size(); return a, ta
    def cmp_by(keyf, label, order=None):
        a, ta = by(N, tn, keyf, label); b, tb = by(D, tdd, keyf, label)
        keys = order if order else sorted(set(a.index) | set(b.index))
        return [{label: str(k), "야간판매": int(a.get(k, 0)), "야간팀일": int(ta.get(k, 0)), "야간팀일당": r(a.get(k, 0) / max(ta.get(k, 0), 1), 2), "주간판매": int(b.get(k, 0)), "주간팀일": int(tb.get(k, 0)), "주간팀일당": r(b.get(k, 0) / max(tb.get(k, 0), 1), 2)} for k in keys if a.get(k, 0) or b.get(k, 0)]
    DOW = ["월", "화", "수", "목", "금", "토", "일"]
    out["요일별"] = cmp_by(lambda d: DOW[pd.Timestamp(d).day_of_week], "요일", DOW)
    out["주차별"] = cmp_by(lambda d: f"{(pd.Timestamp(d) - pd.Timestamp(start)).days // 7 + 1}주차", "주차")
    def shares(key, label):
        a = N.groupby(key).수량.sum(); b = D.groupby(key).수량.sum(); keys = sorted(set(a.index) | set(b.index))
        return [{label: str(k), "야간": int(a.get(k, 0)), "야간비중": r(a.get(k, 0) / max(a.sum(), 1) * 100, 1), "주간": int(b.get(k, 0)), "주간비중": r(b.get(k, 0) / max(b.sum(), 1) * 100, 1)} for k in keys]
    out["점포유형"] = shares(C["stype"], "구분"); out["브랜드"] = shares(C["chain"], "브랜드"); out["색상"] = shares(C["color"], "색상"); out["경로"] = shares(C["method"], "경로")
    tr = tn.groupby("팀번호").agg(운영일=("판매", "size"), 판매일=("판매", lambda x: int((x > 0).sum())), 판매=("판매", "sum"), 팀일당=("판매", "mean"), 최대=("판매", "max")).round(2).reset_index().sort_values("판매", ascending=False)
    tr["팀번호"] = tr.팀번호.astype(int); out["팀별"] = recs(tr)
    st = N.groupby([C["store"], C["chain"], C["stype"]]).수량.sum().reset_index().sort_values("수량", ascending=False).head(15); st.columns = ["점포", "브랜드", "구분", "판매"]; out["점포상위"] = recs(st)
    bins = [-1, 0, 1, 2, 3, 4, 5, 7, 9, 999]; labels = ["0", "1", "2", "3", "4", "5", "6~7", "8~9", "10+"]
    dn = (pd.cut(tn[tn.판매 > 0].판매, bins=bins, labels=labels).value_counts(normalize=True).sort_index() * 100).round(1); dd = (pd.cut(tdd[tdd.판매 > 0].판매, bins=bins, labels=labels).value_counts(normalize=True).sort_index() * 100).round(1)
    out["분포"] = [{"판매": str(k), "야간": r(dn.get(k, 0), 1), "주간": r(dd.get(k, 0), 1)} for k in labels]
    out["월전체"] = month_split(sa, start[:7], pl, C)
    return out

def month_split(sa, ym, pl, C):
    """달 전체를 주간·야간으로 나눈 포스트 리포트용 표. 부스 수는 convert.py 가 만든 stores.json(진행 완료 점포 탭), 주간 배정 팀·일은 schedule.json, 야간 배정은 야간 방문 계획표."""
    def load(name):
        s = json.load(open(os.path.join(ROOT, "docs", "data", name), encoding="utf-8")); dd = s["dict"]; ci = {c: i for i, c in enumerate(s["cols"])}
        dec = lambda c, v: dd[c][v] if isinstance(dd.get(c), list) and isinstance(v, int) else v
        return [{c: dec(c, rr[i]) for c, i in ci.items()} for rr in s["rows"]]
    try: st = [x for x in load("stores.json") if str(x["일자"]).startswith(ym)]
    except Exception as e: print("  stores 건너뜀", e); st = []
    try: sc = [x for x in load("schedule.json") if str(x["일자"]).startswith(ym)]
    except Exception as e: print("  schedule 건너뜀", e); sc = []
    M = sa[sa.일자.astype(str).str.startswith(ym)]
    # 달이 진행 중이면 리포트 마지막 날까지만 배정으로 센다 (스케줄·야간 계획표는 달 전체가 들어 있음)
    last = str(M.일자.max()) if len(M) else None
    if last:
        sc = [x for x in sc if str(x["일자"]) <= last]; st = [x for x in st if str(x["일자"]) <= last]
        if pl is not None: pl = pl[pl.일자 <= last]
    rows = []
    for lab, night in (("주간", False), ("야간", True)):
        df = M[M.야간 == night]; b = [x for x in st if (x["시간대"] == "야간") == night]
        if night: plan = int(len(pl)) if pl is not None else None; teams = int(pl.팀번호.nunique()) if pl is not None else None
        else: plan = len({(x["일자"], x["팀"]) for x in sc}) or None; teams = len({x["팀"] for x in sc}) or None
        days = int(df.일자.nunique()); q = int(df.수량.sum()); nb = len(b); sold = sum(1 for x in b if (x["판매"] or 0) > 0)
        cvs = int(df[~df.MPOS].수량.sum()); mpos = int(df[df.MPOS].수량.sum())
        rows.append({"구분": lab, "일수": days, "팀수": teams, "배정팀일": plan, "부스": nb, "점포": sum(1 for x in b if x["구분"] == "점포"), "흡연구역": sum(1 for x in b if x["구분"] == "흡연구역"),
                     "판매발생부스": sold, "판매발생비율": r(sold / max(nb, 1) * 100, 1), "판매": q, "CVS": cvs, "MPOS": mpos, "CVS비중": r(cvs / max(q, 1) * 100, 1), "부스당판매": r(q / max(nb, 1)), "일평균판매": r(q / max(days, 1)),
                     "일평균CVS": r(cvs / max(days, 1)), "일평균MPOS": r(mpos / max(days, 1)), "배정당판매": r(q / plan) if plan else None,
                     "회원가입": int(df.회원.sum()), "회원가입율": r(df.회원.sum() / max(q, 1) * 100, 1), "카카오": int(df.카카오.sum()), "카카오율": r(df.카카오.sum() / max(q, 1) * 100, 1), "기프트카드": int(df.기프트.sum()), "복수구매": int(df.복수.sum())})
    a, n = rows
    def add(k): return (a[k] or 0) + (n[k] or 0)
    tq = add("판매"); tb = add("부스"); tp = add("배정팀일"); days = int(M.일자.nunique())
    rows.append({"구분": "합계", "일수": days, "팀수": add("팀수"), "배정팀일": tp, "부스": tb, "점포": add("점포"), "흡연구역": add("흡연구역"), "판매발생부스": add("판매발생부스"), "판매발생비율": r(add("판매발생부스") / max(tb, 1) * 100, 1),
                 "판매": tq, "CVS": add("CVS"), "MPOS": add("MPOS"), "CVS비중": r(add("CVS") / max(tq, 1) * 100, 1), "부스당판매": r(tq / max(tb, 1)), "일평균판매": r(tq / max(days, 1)), "일평균CVS": r(add("CVS") / max(days, 1)), "일평균MPOS": r(add("MPOS") / max(days, 1)),
                 "배정당판매": r(tq / tp) if tp else None, "회원가입": add("회원가입"), "회원가입율": r(add("회원가입") / max(tq, 1) * 100, 1), "카카오": add("카카오"), "카카오율": r(add("카카오") / max(tq, 1) * 100, 1), "기프트카드": add("기프트카드"), "복수구매": add("복수구매")})
    dq = M.groupby(["일자", "야간"]).수량.sum().unstack(fill_value=0)
    daily = [{"일자": str(i), "주간": int(rw.get(False, 0)), "야간": int(rw.get(True, 0)), "합계": int(rw.get(False, 0) + rw.get(True, 0))} for i, rw in dq.iterrows()]
    return {"표": rows, "일별": daily}

def run():
    months = []
    for mdir in sorted(glob.glob(os.path.join(BASE, "*월"))):
        fs = [f for f in glob.glob(os.path.join(mdir, "*.xlsx")) if re.search(r"_(\d{4})(?:_v\d+)?\.xlsx$", f) and not os.path.basename(f).startswith("~$")]
        if not fs: continue
        f = max(fs, key=lambda p: (re.search(r"_(\d{4})(?:_v\d+)?\.xlsx$", p).group(1), int((re.search(r"_v(\d+)\.xlsx$", p) or [0, 0])[1])))
        try: o = one_month(f)
        except Exception as e: print("  night 건너뜀", os.path.basename(f), e); o = None
        if o: months.append(o)
    months.sort(key=lambda o: o["월"])
    json.dump(months, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(f"  night.json: {len(months)}달 ({', '.join(o['월'] + ' 야간 ' + str(o['야간']['판매']) + '대' for o in months)})")
run()
