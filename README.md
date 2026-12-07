# naver-blog-seo-tools

네이버 블로그 글이 검색에서 어떻게 보이는지 점검하는 작은 Node.js 도구 모음입니다.
**로그인하지 않고 읽기만 합니다.** 네이버의 확인·제한 화면이 뜨면 우회하지 않고 멈춥니다.

Small Node.js tools for checking how Naver Blog posts perform in Naver search (read-only, no login).

## 설치

```bash
npm install
npx playwright install chromium   # 설치된 Chrome이 있으면 그걸 먼저 씁니다
```

Node.js 18 이상이 필요합니다.

## 도구

| 명령 | 하는 일 | 키 필요 |
|---|---|---|
| `node scripts/keyword_top.js "키워드"` | 블로그 탭 상위 10개 글의 글자·사진·소제목·키워드 수, 블로그 규모(공개 RSS 기준 추정), 자동완성·관련 검색어 | 없음 |
| `node scripts/rank_check.js --blog 아이디` | 내가 최근 쓴 글이 키워드별로 블로그 탭·통합검색(PC·모바일)에서 몇 위인지, AI 브리핑 출처에 들어갔는지 | 없음 |
| `node scripts/keywords.js "키워드"` | 최근 30일 월간 검색수(PC·모바일)와 연관 키워드 | 네이버 검색광고 API |
| `node scripts/reflow.js 초안.json [--write]` | 모바일 화면에서 글자 중간이 접히지 않게 어절 단위로 줄바꿈 | 없음 |

### rank_check 키워드 지정

`data/rank/keywords.json`에 글번호별 키워드를 적어 둡니다. 첫 번째가 메인 키워드입니다.

```json
{ "224483401071": ["메인 키워드", "서브 키워드"] }
```

결과는 `data/rank/<날짜>.json`에 쌓이고, 다음 실행 때 직전 기록과 비교해 보여 줍니다.

### keywords.js API 키

`.env.example`을 `.env.local`로 복사하고 [네이버 검색광고](https://searchad.naver.com) API 키를 넣으세요. `.env.local`은 커밋되지 않습니다.

### reflow 초안 형식

```json
{ "kind": "economy", "blocks": [{ "type": "text", "text": "본문…" }] }
```

`✔ ※ ▶ ( 자료: URL [스티커: …]`로 시작하는 줄은 그대로 두고, `《 … 》` 구간은 그 안에서만 다시 채웁니다.

## 주의

- 검색 화면 구조가 바뀌면 결과를 못 읽을 수 있습니다. 그럴 땐 "결과를 못 읽음"으로 표시합니다.
- 요청 사이에 3~6초씩 쉬고, 한 번에 확인하는 키워드 수를 제한합니다(`--max`). 짧은 시간에 많이 돌리지 마세요.
- 남의 글 본문은 저장하지 않고 숫자만 남깁니다.
- 블로그 규모는 공개 RSS(최근 글 최대 50개)로 짐작한 참고값이고 네이버 공식 지수가 아닙니다.

## 테스트

```bash
npm test
```

## 라이선스

MIT
