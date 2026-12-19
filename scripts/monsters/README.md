# 몬스터 그림과 동작

영웅과 같은 크기 기준으로 그린 전투용 원화입니다. 일반 적 13종과 중간보스 6종, 스테이지 보스 7종을 28개 시트에 담았습니다. 카밀라와 아슈바엘은 변신용 그림이 따로 있습니다. 이그니스의 노심과 주먹을 포함해 모두 280칸입니다.

## 게임에서 확인하기

`npm run dev`로 서버를 시작하고 게임 주소 뒤에 다음 경로를 붙입니다.

- `/boss-preview.html#monsters`에서 일반 적의 동작을 선택합니다. 카드를 누르면 크게 볼 수 있고, 좌우 방향키로 다른 적을 고릅니다.
- `/boss-preview.html`에서 지역과 보스의 형태를 선택합니다. 공격 동작과 일시정지 버튼으로 자세를 확인합니다.

## 원화와 제작 기록

[일반 몬스터](regular.md) · [중간보스](midbosses.md) · [보스와 변신 형태](bosses.md)

원화는 `art/`에 무손실 WebP로 보관합니다. 회랑의 세 몬스터는 `gallery.webp` 한 장을 공유합니다. 각 몬스터의 JSON에 원본 칸 순서, 몸체 높이, 발 위치를 기록합니다. 한 장의 시트에 여러 원화를 쓸 수 있습니다. 예를 들어 망령의 피격 자세는 기본 시트의 해당 칸을 `-1`로 제외하고 별도 그림을 10번에 배치합니다.

## 시트 만들기

프로젝트 최상위 폴더에서 Node.js와 Chrome 또는 Chromium을 사용합니다. 브라우저를 자동으로 찾지 못하면 `CHROME_PATH`를 지정하세요. WebP 저장에는 `cwebp`가 필요합니다.

```sh
node scripts/monsters/pack.mjs wraith --preview
node scripts/monsters/pack.mjs wraith
npm run test:combat
```

첫 명령은 `.cache/monsters/wraith/`에 `preview.png`와 `report.json`을 만듭니다. 손발이나 장비가 잘리거나 옆 칸에 섞이지 않았는지 살펴보세요. 두 번째 명령은 `public/assets/monsters/wraith.webp`를 갱신합니다.

일반 적과 인간형 보스는 [매니페스트](../../public/assets/manifest.json)의 애니메이션을 사용합니다. 나머지 형태는 [BossFrames.ts](../../src/graphics/boss/BossFrames.ts)에서 공격 상태와 경과 시간에 맞춰 프레임을 선택합니다. 시트를 바꿀 때는 [Illustrations.ts](../../src/graphics/boss/Illustrations.ts)의 번개, 혀, 주먹 표시 위치도 확인하세요.
