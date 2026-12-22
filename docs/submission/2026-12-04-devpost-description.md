# Sadari Devpost 제출 원고

## Project name

Sadari

## Elevator pitch

Tie one rope a day. Help your zodiac animal climb the rankings and leave the next Reddit player a different puzzle.

## Project story

````markdown
## One rope can change two animals’ fortunes

Sadari turns the Korean paper game _sadari-tagi_ into a daily puzzle played on a shared Reddit ladder. Six zodiac animals start at the top. Each one follows its line down and crosses every rope it meets. Your job is to change where your animal finishes with one rope.

## Play a turn

Open the Reddit demo post and select **Tie today’s rope**. You’re dealt an animal for the day. Use **Trace 1st** to follow the current leading path, or **Trace 2nd** if you’re already in first. Pick an open dot, confirm your rope, and watch your animal take the new route. Your stars reflect how close you got to the best finish available in that position.

## The next player inherits your move

Everyone in the subreddit plays on the same board. A rope that saves your animal can send another one down the rankings, and the next player has to work with what you left behind. When the board fills up, each new rope breaks the oldest one. The result card shows what your move changed and lets you copy a short recap for the post’s comments.

## A reason to come back

Every hour, a bell awards team points to the top three animals. A goblin ties a rope after the bell, so the ladder can change even on a quiet day. At midnight UTC, the day’s team results close and a fresh ladder appears in a new Reddit post. Players can compare weekly stars and keep a daily streak.

## How I built it

Sadari runs inside a Reddit Interactive Post using Devvit Web, React, TypeScript and Redis. The client and server share the same ladder rules. If the board changes while you’re choosing, Sadari asks you to look again and keeps your turn available. The zodiac artwork is inspired by Korean folk painting. I used AI tools during development and to generate the character portraits.
````

## Built with

Devvit, Reddit, TypeScript, React, Redis, Hono, Vite, Tailwind CSS, SVG

## Devpost 입력값

| 필드 | 입력값 |
| --- | --- |
| developers.reddit.com app page | [Sadari on Devvit](https://developers.reddit.com/apps/sadari-ladder26) |
| Link to test post | [Play Sadari on Reddit](https://www.reddit.com/r/sadariplaytest/comments/1yder9g/sadari_day_1_dog_dragon_monkey_rat_tiger_pig_one/) |
| Try it out links | [게임 게시물](https://www.reddit.com/r/sadariplaytest/comments/1yder9g/sadari_day_1_dog_dragon_monkey_rat_tiger_pig_one/), [공개 테스트 서브레딧](https://www.reddit.com/r/sadariplaytest/), [Devvit 앱 페이지](https://developers.reddit.com/apps/sadari-ladder26) |
| Is this submission a ported game? | No, this submission is not a ported game |
| If this app is a port, please link your original game | `N/A` |
| README | 앱 루트의 영문 [README.md](../../README.md) |

## 제출 자료

- [대표 이미지](media/sadari-cover.jpg)
- 실제 Reddit 화면 [게임 게시물](media/01-reddit-post.jpg) · [경로 확인](media/02-trace-the-ladder.jpg) · [줄 선택](media/03-choose-a-rope.jpg) · [한 수의 결과](media/04-turn-result.jpg)
- 43초 데모 영상(저장소에는 넣지 않음) · [영상 구성과 게시 요건](2026-12-04-video-script.md)

## 검수 메모

- Devvit `sadari-ladder26@0.0.3`이 공개 테스트 커뮤니티 `r/sadariplaytest`에 설치됐다. 공개 게시물 조회와 테스트 계정의 게임 실행 및 줄 확정을 확인했다. 줄을 두려면 Reddit 로그인이 필요하다.
- 일별 게시물의 제목은 그날의 동물을 표시한다. 앱은 게시물 날짜와 관계없이 현재 날짜의 사다리를 불러오므로 제출 링크 하나로 계속 접속할 수 있다.
- 테스트 수에서 돼지가 4위에서 2위로 올라 별 3개를 받았고, 같은 줄로 개가 2위에서 4위로 내려갔다. 갤러리와 영상은 이 실제 플레이를 사용한다.
- [Devpost 초안](https://devpost.com/submit-to/31644-reddit-s-game-of-the-day-hackathon/manage/submissions/1335668-sadari/project_details/edit)
- 데모 영상과 공개 코드 저장소는 선택 사항이다. 영상 링크를 넣을 경우 실제 게임 화면을 담은 1분 미만 영상을 지정된 서비스에 공개한다. [공식 제출 규칙](https://redditgameofday2026.devpost.com/rules)
- 마감은 **2026년 12월 9일 오전 11시 한국시간**이다. [공식 일정](https://redditgameofday2026.devpost.com/details/dates)
