# Elevator Parking Simulator

boarding-sim 인터페이스를 따르는 틱 기반 엘리베이터 **대기 배치(파킹)** 시뮬레이터.

건물은 **아파트 / 회사 / 백화점** 중에서 고른다. 기본은 아파트. UI는 영문.

## 목표

유휴 엘리베이터를 **어느 층에 보내 대기시킬지**에 따라 운용 효율이 어떻게 달라지는지 시각적으로 비교한다.

## 공정 비교

- **Scenario seed**로 승객 스트림을 고정한 뒤, 파킹 전략만 바꿔 비교한다.
- **Replay** = 같은 스트림 재실행
- **Compare all** = 브라우저에서 headless로 전 전략 일괄 실행 (서버 없음)

## 아파트 트래픽 (기본)

OD는 **아파트** 가정: 로비↔주거층이 기본, 주거층↔주거층은 interfloor만.

### Traffic period (출발층 믹스)

네 아파트의 실측 평균 (Siikonen 2013, [`data/README.md`](data/README.md)).

| 시간대 | 로비 출발 | 위층 출발 |
| --- | ---: | ---: |
| 아침 6–10시 | 20% | 80% |
| 낮 10–16시 | 40% | 60% |
| 저녁 16–19:15 | 53% | 47% |
| 늦은 저녁 19:15–24시 | 71% | 29% |

목적지는 아래 규칙으로 뽑는다 (period와 독립).

### Arrival rate (도착률)

틱마다 **최대 1명**이 `p = arrivalRate`로 등장하는 Bernoulli 시행. 기본 **2.5%** → 평균 40틱(약 1분)에 1명, 주민 300명의 아침 평균. 연속시간 Poisson의 이산 근사(지수 간격 샘플링은 아님).

시나리오 길이·혼잡도에 직접 영향. seed와 함께 시나리오 키에 포함.

### Interfloor trips (층간 통행)

**상부 출발**일 때 목적지가 로비가 아니라 **다른 상부층**일 확률. 시간대별 실측값(4–18%), 아침 기본 **4%**.

- 로비 출발 → 항상 상부
- 상부 출발 → `(1 − interfloor%)` 로비, `interfloor%` 다른 주거층

낮추면 상하행(로비) 위주, 높이면 중간층 정차가 늘어난다.

회사와 백화점은 building type으로 나눠 두었다. 회사는 실측(Peters & Evans 2008), 백화점은 가정이다.

## 배차 / 탑승

Collective **SCAN**: 진행 방향과 같은 홀콜만 정차·탑승. 턴어라운드 층에서만 반대 방향 탑승 허용  
→ 하행 호출 3/4/6/7이면 **7→6→4→3→1**.

## 건물 뷰

`Out | Fl | E1…En | Hall` — 내린 승객 / 대기 승객, 호버 툴팁

## 핵심 지표

- Avg / Max Wait (ticks) — 서비스 품질 / 랭킹 1차 목표
- Empty Travel (floors)
- **IdleFrac** — IDLE|PARKING car-ticks / (ticks × elevators). 포화도 진단. ≥25% parking-sensitive, &lt;10% saturated, 그 사이 mixed
- Ticks / Completed

컨트롤은 **Policy**(파킹; 이후 zoning) / **Environment**(건물·트래픽·seed) / **Playback**(속도)로 나뉜다.

## Insights

원본: [`INSIGHTS.md`](INSIGHTS.md) · [`INSIGHTS.ko.md`](INSIGHTS.ko.md)

1. 두 대면 한 대는 로비, 한 대는 중간층. 모든 층 조합 중 가장 좋은 것과 0.1초도 차이 나지 않는다
2. 하루 동안 바뀌는 것은 사람들의 이동 패턴이고, 규칙은 하나로 둔다. 네 시간대 모두에서 로비 전부 / 제자리보다 대기가 짧다
3. 최적화 모델은 다음 호출 하나만 보기 때문에, 한 대가 바쁠 때 손해를 본다
4. 아파트, 회사, 백화점 모두 하루 전체로는 규칙이 이긴다. 올라간 사람은 내려오므로 로비 출발은 절반 정도다. 회사 출근 시간만 예외다
5. 하루의 로비 출발이 약 3분의 2를 넘으면 깨지고(예: 올라갈 때만 타는 백화점), 엘리베이터가 쉴 틈이 없으면 차이가 작다

## 전략 카탈로그

비행기 boarding(WilMA, back-to-front 등)처럼 **만능 1등 전략은 없다**. 트래픽 레짐에 따라 순위가 바뀐다.

| 전략 | 유휴 차 | 전형적 적합 |
| --- | --- | --- |
| Stay | 마지막 정차층 | 반응형 베이스라인 |
| Lobby | 1층 | 상행 피크(귀가) |
| Mid | 중간층 | 절충 |
| Spread | 축을 따라 균등 홈 | 하행 피크(출근) |
| **Simple rule** (`cover`) | 한 대는 로비, 나머지는 고르게. 비어 있는 가장 가까운 자리로 | 하루 종일 (추천) |
| Demand | call-heat 쪽 | 적응 휴리스틱 |
| Optimized | 쉬는 대수에 맞춰 매번 다시 배치 | 대기는 가장 짧지만 이동이 많음 |

**Batch N**: seed N개 mean/win-rate·CSV. CLI: `npm run weekday` / `npm run placements` / `npm run sensitivity` / `npm run batch`.

## 조절 가능 파라미터

**Policy**: Parking strategy, Hall dispatch (sticky | reassign)  
**Environment**: scenario seed, traffic period, interfloor %, door dwell, floors, elevators, capacity, arrival rate, target  
**Playback**: sim speed; batch N

## 이후 확장 (보류)

포트폴리오 스토리가 필요할 때만: 서비스 존, arrival-probability parking, MDP 로비 대수, 층별 홀 capacity, office OD.
