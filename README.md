# Ploom Mobile Booth Official

보고용 데일리 리포트(엑셀)만으로 만드는 공식 자료 사이트. 구글 시트와 연동하지 않으며 자동 갱신도 없다.

## 자료 갱신 (매일)
1. 새 보고용 파일을 `C:\Users\VRID\OneDrive\Desktop\2026 Ploom Project\D2C\데일리 리포트\보고용\<N월>\` 에 저장한다.
   파일 이름의 `_MMDD` 가 가장 큰 파일을 그 달의 최신으로 쓴다. (작년 파일은 `VRID\에이전트\2025\데일리리포트\`)
2. `py -3 scripts/convert.py` → `docs/data/*.json` 이 다시 만들어진다.
3. 커밋 후 푸시하면 깃허브 페이지에 반영된다.

## 색상 정정 (MPOS 기준)
- 4~11월 활동일 151일을 MPOS 승인 수량과 대조하면 하루 총수량은 전부 같고(MPOS 취소를 리포트가 환불 줄로 적은 7대만 차이), 4~7월 11일은 색상만 다르다(38대). convert.py 의 COLOR_FIX 가 그 줄들을 MPOS 색상별 수량에 맞춰 고친다. MPOS 원본엔 점포가 없어 같은 시간대의 리포트 줄 중에서 골랐으므로 점포 단위는 추정이고, 날짜·색상 합계는 MPOS 와 같다.

## 판매 데이터 탭의 "판매 없는 활동 줄"
- 11월부터 판매 데이터 탭에 수량·경로·색상이 모두 빈 줄(그날 활동은 했지만 판매가 없는 팀·일)이 들어 있다. convert.py 는 이 줄을 판매로 세지 않고(sales.json 제외), solo.py·night.py 는 "운영 팀·일"(판매 0)로 센다. 수량이 0인 줄(환불)은 0으로 센다.

## 넣지 않는 것
- 영업사원·에이전트·점주·확인자 이름, 비용 분석(Summary 탭의 Cost Analysis).

## 구성
- `scripts/convert.py` 엑셀 → JSON (탭별 머리글을 키워드로 맞추므로 달마다 열 이름이 조금 달라도 된다)
- `docs/index.html`, `docs/app.js` 화면과 집계 (브라우저에서 계산), `docs/dash.js`·`docs/style.css` 그래프 엔진과 스타일
- `docs/data/` daily(데일리 리포트), sales(판매 데이터), stores(진행 점포), cvs(차용), feedback(피드백), schedule(스케줄, 이름 제외), meta(파일 목록)

## 추가 자료
- `funnel.json`: `세일즈 데이터\Raw Data\*RRP Activation Data*.xlsx` 의 "(Raw) Activation" 시트에서 Channel = Ploom Agent 행만 (가장 최근 파일). 새 파일이 오면 convert.py 를 다시 돌리면 된다.
- `ops.json`: 내부 사이트(ploom-report)의 팀·일 활동 요약을 달별 평균으로만 옮긴 것(시작 시각·활동 시간·방문 점포). 팀 번호·이름은 없다.

## 야간 운영 (메뉴 "활동 퍼널" 아래 절)
- `scripts/night.py` 가 달별 최신 보고용 파일의 판매 데이터 탭 주간/야간 열로 야간 운영을 집계해 docs/data/night.json 을 만든다 (pandas 필요). convert.py 끝에서 함께 실행된다.
- "판매 발생 팀·일" 기준으로 야간·주간을 같은 날짜 범위에서 비교하고, 배정 기준 수치는 `…\D2C\야간 에이전트\*Night Visit Plan*.xlsx` 의 야간 세일즈 스케줄 탭(시간 = NIGHT 행)에서 읽는다. 계획표 파일이 없으면 배정 수치만 빠진다. 야간 판매가 있는 달만 나온다.

## 1인 근무 vs 2인 근무 (메뉴 "활동 퍼널" 맨 아래 절)
- `scripts/solo.py` 가 달별 최신 보고용 파일에서 스케줄 탭의 "1인 근무" 표시(비고)와 판매 데이터 탭만으로 1인·2인 팀을 비교해 docs/data/solo.json 을 만든다 (pandas 필요). convert.py 끝에서 함께 실행된다.
- 판매 비교는 판매 데이터 탭에 Team ID 가 있는 날부터(11월은 11/10~). 야간 제외. 영업사원·에이전트 이름과 인력사는 옮기지 않는다(광고주용). 비교는 1인 팀 vs 2인 팀 전체. 상단 필터와 무관하게 그 달 자료를 보여 준다(월 필터로 달만 고를 수 있음).
- "1인 근무" 표시가 있는 달이 없으면 절에 안내만 나온다.

## 재고 관리 (메뉴 "재고 관리": 디바이스·프런트 패널·기프트카드·MPOS 대조)

- 출처: 데일리 리포트 메일의 [디바이스 재고] 표. 보고용 엑셀에는 없어서 메일을 보고 손으로 옮긴다.
- 야간 프리샘플링(100원 결제)은 `scripts/sampling.py` 가 MPOS 폴더의 `… Free Sampling MPOS 결제내역_MMDD.xls`(달별 최신, xlrd 필요) → docs/data/sampling.json. 입고는 DEVICE_IN 의 "야간 (프리샘플링)" 줄.
- 디바이스 입고 내역은 `scripts/inventory.py` 의 DEVICE_IN 에 (일자, 구분, {색상: 수량}, 비고) 로 추가 → docs/data/device_in.json. 10월 이후 입고는 ROWS 의 입고 칸에도 넣어야 한다. 3~9월 줄은 "디바이스 입고 현황.xlsx"(브리드 창고 입고, 진열용 DP 포함) 정리 파일에서 옮긴 것.
- 자료: `scripts/inventory.py` 의 `ROWS` 에 하루 한 줄(야간은 따로 한 줄)을 추가한 뒤 `py -3 scripts/inventory.py` 실행 → `docs/data/inventory.json`.
  한 줄 = (일자, 주간/야간, [전일 4색], [입고 4색] 또는 None, [소진 4색], [마감 4색], 비고). 색상 순서는 제트 블랙·네이비 블루·로즈 골드·실버.
  실행하면 전일+입고−소진=마감이 안 맞는 줄을 알려 준다.
- 화면은 필터와 상관없이 전 기간(2026-10-08~)을 보여 주고, MPOS 결제 수량(판매 데이터 탭의 MPOS 경로 수량 합)과 소진을 날짜별로 비교한다. 소진은 곧 MPOS 결제 수량이다.
- 프런트 패널: 입고는 `scripts/inventory.py` 의 `PANEL_IN` 에 (일자, {색상: 수량}, 비고) 로 추가 → `docs/data/panel.json`. 반납·반출은 수량을 음수로 넣는다(예: 12/1 라벤더 −50 광고주 반납). 음수 줄은 입고 횟수·입고 누계에 안 들어가고 잔여에서만 빠진다. 지급은 판매 데이터 탭의 Front Panel Color·Qty 열을 변환(`sales.json` 의 패널·패널색상, 한 줄에 여러 색상이면 'A / B'와 '1 / 1')해 날짜별·색상별로 더한다. 색상 이름은 convert.py 의 `pcolor()` 가 공식 패널 재고 마감표 이름(제트 블랙·프리미엄 제트블랙·다크 오키드·글로셔 화이트·글로셔 화이트 패턴 등, PANEL_IN 과 같음)으로 맞춘다. 첫 입고일(2026-11-20) 이후 지급만 센다.
- MPOS 결제 대조: `scripts/mpos.py` 가 `…\D2C\MPOS\보고용\N월\` 의 달별 최신 파일(그 달 모든 날이 탭)을 읽어 날짜별 승인 수량·건수·취소·색상별 수량만 `docs/data/mpos.json` 에 남긴다(승인번호 등 개인 정보는 옮기지 않음). `convert.py` 끝에서 함께 실행되므로 결제 파일을 폴더에 넣고 변환만 하면 된다. 화면은 리포트의 MPOS 경로 판매와 날짜·색상별로 비교한다.
- 스타벅스 기프트카드: 입고는 `scripts/inventory.py` 의 `GIFT_IN` 에 (일자, 수량, 비고) → `docs/data/gift.json`. 사용은 판매 데이터 탭의 기프트카드 제공 수량(`sales.json` 기프트카드) 날짜별 합. 첫 입고일(2026-10-01 시작 수량) 이후만 센다.
