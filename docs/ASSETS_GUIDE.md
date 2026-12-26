# 《붉은 일식의 성채》 외부 에셋 교체 가이드 (ASSETS GUIDE)

이 문서는 **코드 수정 없이** `public/assets/` 폴더의 파일 교체와 `public/assets/manifest.json` 설정만으로 게임의 배경, 아이콘, 초상화, 캐릭터 스프라이트 시트, BGM/SFX 사운드, 오프닝과 엔딩 영상을 업그레이드하는 방법을 안내합니다.

---

## 1. 핵심 동작 원리 (자동 폴백 / Fallback)

- 게임 부팅 시(`BootScene` 및 오프닝 로더) `public/assets/manifest.json`을 자동으로 읽어 **`"enabled": true`** 이고 유효한 `path`가 지정된 에셋만 프리로드합니다.
- `"enabled": false`인 슬롯은 네트워크 요청을 보내지 않아 불필요한 404 로그가 발생하지 않습니다.
- 파일이 없거나 손상된 경우 이미지와 음향에는 내장 그래픽과 합성음을 사용합니다. 영상의 재생과 오류 처리는 4-6, 4-7을 참조하세요.

---

## 2. 폴더 구조

```text
public/assets/
├── manifest.json                 # 전체 외부 에셋 활성화/경로/메타데이터 설정 파일
├── procession/                   # 영웅 선택 전신 원화와 성채 배경
├── level-up/                     # 스테이지 정산용 5인 액션 원화 (투명 WebP)
├── portraits/                    # 플레이어 5직업 초상화 (기본 활성화)
│   ├── paladin.png
│   ├── mercenary.png
│   ├── witchhunter.png
│   ├── cleric.png
│   └── mage.png
├── backgrounds/                  # 스테이지 1~4 및 진엔딩 여명 배경 (기본 활성화)
│   ├── bg_stage1.png             # Stage 1: 폐허가 된 대성당
│   ├── bg_stage2a.png            # Stage 2A: 지하 납골당
│   ├── bg_stage2b.png            # Stage 2B: 핏빛 수도원
│   ├── blood-moon-reliquary.webp # 적월의 성유물 밀실
│   ├── bg_stage3.png             # Stage 3: 피의 용광로
│   ├── tempest-spire-armory.webp # 4A 폭풍 첨탑의 비밀 병기고
│   ├── observatory-of-the-eye.webp # 4B 마안의 천문대
│   ├── bg_stage4.png             # Stage 4: 심연의 알현실
│   └── bg_ending_dawn.png        # True Ending: 해방된 성채의 여명
├── icons/                        # 영웅별 무기, 공용 예비 무기와 도구 아이콘
│   ├── armory.webp               # 영웅 5명 × 무기 4등급
│   ├── iron_default.png          # 강철 기본 무장
│   ├── crimson_flame.png         # 성화의 불꽃 무기
│   ├── silver_storm.png          # 은빛 뇌전 룬 무기
│   ├── eclipse_relic.png         # 붉은 일식의 성유물
│   ├── dagger.png                # 투척 단검
│   ├── holy_water.png            # 성수병
│   ├── potion.png                # 치유 물약
│   └── magic_scroll.png          # 직업 대마법 스크롤
├── sprites/                      # 캐릭터·적·마수·보스 스프라이트 시트 (선택 오버라이드)
│   └── README.txt
├── audio/
│   ├── bgm/                      # 스테이지/보스/상점/엔딩 BGM (.ogg / .mp3)
│   │   └── README.txt
│   └── sfx/                      # 전투/UI 효과음 (.ogg / .mp3)
│       └── README.txt
└── videos/
    ├── opening.mp4
    ├── endings/                  # paladin, mercenary, witchhunter, cleric 직업별 MP4
    └── README.txt
```

---

### 스테이지 정산 원화

`level-up/`의 `paladin.webp`, `mercenary.webp`, `witchhunter.webp`, `cleric.webp`, `mage.webp`는 파일명으로 직접 불러옵니다. 4∶5 세로 구도의 투명 WebP를 사용하세요. 솔로 화면에서는 왼쪽을 채우고 협동 화면에서는 상단 위주로 보이므로, 얼굴과 대표 장비를 위쪽에 배치하세요. 파일을 불러오지 못하면 `procession/`의 같은 이름 원화를 사용합니다.

## 3. `manifest.json` 작성법

`public/assets/manifest.json`의 모든 경로는 `public/` 기준 상대 경로(`assets/...`)로 작성합니다.

```json
{
  "version": 1,
  "portraits": { ... },
  "backgrounds": { ... },
  "icons": { ... },
  "sprites": { ... },
  "audio": {
    "bgm": { ... },
    "sfx": { ... }
  },
  "videos": {
    "opening": { ... },
    "endings": { ... }
  }
}
```

> **주의**: JSON 파일에는 주석(`//`, `/* */`)이나 마지막 쉼표(trailing comma)를 넣지 마세요. JSON 문법 오류가 나면 안전을 위해 전체가 내장 에셋 폴백으로 전환됩니다.

---

## 4. 에셋별 권장 규격 및 설정 가이드

### 4-1. 초상화 (`portraits`)

| 항목 | 권장 규격 |
| --- | --- |
| 해상도 / 비율 | **256×256 ~ 512×512** (1:1 정사각형) |
| 포맷 | PNG 또는 WebP |
| 필터링 | 자동 `LINEAR` (픽셀 아트 설정과 무관하게 선명하고 부드럽게 표시) |
| 슬롯 키 | `paladin`, `mercenary`, `witchhunter`, `cleric` |

적용 위치: 영웅 선택 화면의 하단 초상화, 인게임 좌상단 HUD, 행상인 상점 상단 바, 결과/진엔딩 화면.

---

### 4-2. 스테이지 & 엔딩 배경 (`backgrounds`)

| 항목 | 권장 규격 |
| --- | --- |
| 해상도 / 비율 | **1280×720** 또는 **1920×1080** (**16:9**) |
| 포맷 | PNG 또는 WebP (용량 최적화를 원하면 WebP 권장) |
| 구도 팁 | 스테이지 배경은 하단 약 30~35% 영역에 캐릭터가 이동할 바닥/통로 구도를 두면 벨트스크롤 전투와 가장 자연스럽게 어우러집니다. |
| 필터링 | 자동 `LINEAR` |

지원 슬롯 키:
- `stage1` — Stage 1 폐허가 된 대성당 (시작 지점 미리보기/로비 배경 겸용)
- `stage2a` — Stage 2A 지하 납골당 (분기 카드 미리보기 겸용)
- `stage2b` — Stage 2B 핏빛 수도원 (분기 카드 미리보기 겸용)
- `stage3` — Stage 3 피의 용광로 (출정 카드 미리보기 겸용)
- `stage4` — Stage 4 심연의 알현실 (최종 결전 카드 미리보기 겸용)
- `ending_dawn` — True Ending 해방된 성채의 여명

세부 옵션 예시:
```json
"stage1": {
  "enabled": true,
  "path": "assets/backgrounds/bg_stage1.png",
  "parallaxFactor": 0.14,
  "overlayAlpha": 0.18,
  "floorOverlayAlpha": 0
}
```
- `parallaxFactor` (`0 ~ 0.35`, 기본 `0.14`): 카메라 진행에 맞춰 배경이 부드럽게 패럴랙스 이동하는 여유 비율.
- `overlayAlpha` (`0 ~ 0.75`, 기본 `0.18`): 캐릭터·이펙트 시인성을 확보하는 어둠 톤 오버레이 농도.
- `floorOverlayAlpha` (`0 ~ 0.85`, 기본 `0`): 바닥 이동감(1:1 스크롤)을 은은하게 더하고 싶을 때 사용하는 반투명 내장 바닥 오버레이 농도 (`0`이면 외부 배경의 바닥을 그대로 표시).

---

### 4-3. 무기 & 도구 아이콘 (`icons`)

전투 HUD, 링 메뉴, 필드 보상과 상점은 `icons/armory.webp`에서 영웅별 무기를 읽습니다. 1280×1024 투명 WebP에 256×256 크기로 배치합니다. 왼쪽부터 대검, 도끼, 세검, 철퇴, 지팡이 순이며 위부터 기본, 성화, 뇌전, 일식 순입니다.

아래 규격은 도구와 전투용 예비 아이콘에 적용됩니다.

| 항목 | 권장 규격 |
| --- | --- |
| 해상도 / 비율 | **128×128** (1:1 정사각형, 중앙 정렬 + 여백 8~10% 권장) |
| 포맷 | **투명 배경 RGBA PNG** |
| 필터링 | 자동 `LINEAR` (UI 크기에 맞춰 자동 비율 축소) |

지원 슬롯 키 (총 8종):
- **무기 4종**: `iron_default`, `crimson_flame`, `silver_storm`, `eclipse_relic`
- **도구 4종**: `dagger`, `holy_water`, `potion`, `magic_scroll`

적용 위치:
- `QuickslotBarUI` (화면 상단 중앙 1~5 숫자 퀵슬롯 바)
- `RingMenuUI` (Tab / Q / E 링 메뉴)
- `FieldPickup` (필드에 떨어진 무기와 보급품)
- `BaseStageScene` HUD (좌상단 영웅 패널 장착 무기 아이콘)

---

### 4-4. 캐릭터·적·마수·보스 멀티프레임 스프라이트 시트 (`sprites`)

플레이어는 투명 PNG, 몬스터는 투명 WebP를 사용합니다. 프레임 번호는 왼쪽 위의 0부터 가로로 증가하고 다음 행의 첫 칸으로 이어집니다. 칸의 크기와 기준점은 영웅·일반 적·인간형 보스의 경우 `public/assets/manifest.json`의 `sprites`에, 중간보스와 특수 형태의 경우 `src/graphics/boss/BossFrames.ts`에 있습니다.

| 대상 | 파일 및 칸 크기 | 배치 | 기준점 |
| --- | --- | --- | --- |
| 플레이어 4직업 | `sprites/<id>_battle.png` · 448×336 | 8열 4행, 31번은 빈칸 | (224, 308) |
| 일반 적과 마수 10종 | `monsters/<id>.webp` · 448×320 | 4열 3행 | (224, 292) |
| 인간형 보스 3종 | `monsters/<id>.webp` · 640×448 | 5열 3행 | (320, 412) |
| 중간보스 6종, 오시안, 거미형 카밀라 | `monsters/<id>.webp` · 704×480 | 3열 3행 | (352, 444) |
| 베스페르 | `monsters/vesper.webp` · 848×520 | 3열 3행 | (424, 486) |
| 대악마 아슈바엘 | `monsters/archdemon.webp` · 896×608 | 3열 3행 | (448, 574) |
| 이그니스 | `monsters/ignis.webp` · 640×800 | 2열 2행, 노심과 주먹 | (320, 732) |

[영웅 제작 안내](../scripts/heroes/README.md)와 [몬스터 제작 안내](../scripts/monsters/README.md)를 참고하세요. `node scripts/heroes/pack.mjs paladin --preview` 또는 `node scripts/monsters/pack.mjs minotaur --preview`로 자세를 확인한 뒤 `--preview`를 빼면 배포용 시트를 저장합니다. `scripts/generate-sprite-sheets.mjs`는 이전 버전의 PNG를 생성합니다.

플레이어는 오른쪽을 바라보며 칸의 (224, 308)에 발을 맞춥니다. `originX`는 0.5, `originY`는 308/336입니다. `targetHeight`를 168로 설정하면 게임에 224×168 크기로 표시됩니다. `visualHeight`에는 투명 여백을 제외한 직립 신장을 게임 화면 픽셀로 지정합니다. 이름표와 작은 미리보기에 쓰이는 값이며, 생략하면 칸 전체의 표시 높이를 사용합니다. 다른 크기의 시트로 교체할 때는 이 값들과 `frameWidth`, `frameHeight`를 함께 조정하세요.

- **플레이어** · `hero_paladin`, `hero_mercenary`, `hero_witchhunter`, `hero_cleric`
- **일반 적과 구울** · `enemy_skeleton`, `enemy_cultist`, `enemy_wraith`, `enemy_crimson_knight`, `enemy_mirror_knight`, `enemy_shadow_thief`, `enemy_ghoul`
- **마수** · `enemy_hellhound`, `enemy_blood_bat`, `enemy_magma_spider`
- **인간형 보스** · `enemy_malakor`, `enemy_carmilla`, `enemy_ashvael`
- **필드 프롭 / 픽업 (8종)** · `pickup_chest`(닫힘), `pickup_chest_open`(보상 남음), `pickup_chest_empty`(모두 획득), `pickup_gold`, `pickup_meat`, `secret_door`, `secret_door_open`, `secret_door_sealed`

#### 이그니스의 용암구

3스테이지에서 `public/assets/spells/`의 투명 WebP 세 장을 불러옵니다. `ignis_orb.webp`는 정사각형 중앙에 놓인 용암구, `ignis_orb_trail.webp`는 오른쪽 끝이 탄에 닿는 불길, `ignis_orb_burst.webp`는 오른쪽 한 점에서 왼쪽으로 퍼지는 발사 불꽃입니다. `IgnisOrb.ts`에서 충전과 잔상을 그리고 `BossImpacts.ts`에서 한 번의 발사마다 불꽃을 한 번 표시합니다.

#### 중간보스 방과 비밀문

핏빛 수도원의 적월의 성유물 밀실은 `assets/backgrounds/blood-moon-reliquary.webp`를 입장 시 불러옵니다. 원본 1672×941에서 바닥은 높이 560부터 시작합니다. 배경 구도가 바뀌면 `src/graphics/SecretVault.ts`의 `paintings.stage2b`에서 바닥 경계, 귀환문 중심과 조명 위치를 맞춥니다. 전투 바닥은 게임 화면의 y=318부터 시작합니다.

그리폰 중간보스 방은 4A에서 `tempest-spire-armory.webp`, 4B에서 `observatory-of-the-eye.webp`를 사용합니다. 원본 1672×941에서 바닥 경계는 각각 y=562, y=560입니다. 체력창 아래로 조각과 천구의가 보이도록 벽면은 화면 y=62부터 그립니다. 구도를 바꿀 때는 `SecretVault.ts`에서 귀환문과 조명 외에 병기고 창의 빗줄기와 천구의 고리를 따라 움직이는 빛의 위치도 확인하세요.

모든 중간보스 진입문과 귀환문은 아래 세 이미지를 공유합니다. 각 슬롯은 `assets/sprites/<슬롯 이름>.png`이며 기본으로 활성화됩니다.

| 슬롯 | 그림 | 표시 시점 |
| --- | --- | --- |
| `secret_door` | 횃불이 켜진 나무문 | 입장 전 |
| `secret_door_open` | 문이 열리고 빛이 퍼지는 통로 | 입구에 접근하거나 귀환문이 열릴 때 |
| `secret_door_sealed` | 사슬과 자물쇠로 잠긴 문 | 전투 중 귀환문과 클리어 후 입구 |

그림은 투명 PNG 350×488이며 세 상태의 중앙축과 하단 문턱이 일치해야 합니다. 아래 설정을 세 슬롯에 공통으로 적용하고 파일 경로만 바꾸세요. 열림 또는 봉인 이미지가 없으면 기본 문을 사용합니다. 기본 이미지까지 없으면 해당 상태의 내장 프레임을 사용합니다.

```json
"secret_door": {
  "enabled": true,
  "mode": "single",
  "path": "assets/sprites/secret_door.png",
  "targetHeight": 164,
  "originX": 0.5,
  "originY": 1.0,
  "filter": "LINEAR"
}
```

#### 표준 스프라이트 시트 프레임 인덱스 표

##### A. 플레이어 4직업 (31프레임)

| 애니메이션 키 | 프레임 인덱스 | 프레임 수 | 기본 FPS | 반복 (`repeat`) | 동작 설명 |
| --- | --- | :---: | :---: | :---: | --- |
| `idle` | `[0, 1, 2, 3]` | 4 | 6~7 | `-1` | 호흡, 무기 미세 움직임, 망토/베일 흔들림 |
| `walk` | `[4, 5, 6, 7, 8, 9]` | 6 | 10~11 | `-1` | 6단계 양다리 교차 보행 + 팔 스윙 + 망토 펄럭임 |
| `run` | `[10, 11, 12, 13]` | 4 | 13~14 | `-1` | 상체 전경사 질주(대시) + 큰 보폭 + 망토 휘날림 |
| `attack1` | `[14, 15, 16]` | 3 | 13~16 | `0` | 콤보 1타 (예비 동작 → 전방 베기+검기 → 팔로우쓰루) |
| `attack2` | `[17, 18, 19]` | 3 | 13~16 | `0` | 콤보 2타 (하단 코일 → 올려베기/역베기 → 마무리) |
| `jump` | `[20, 21]` | 2 | 5 | `0` | 도약 무릎 접음(`20`) → 하강 착지 준비(`21`) |
| `guard` | `[22]` | 1 | 1 | `0` | 방패/무기 정면 방어 자세 |
| `hurt` | `[23]` | 1 | 1 | `0` | 뒤로 젖혀지는 피격 경직 |
| `down` | `[24]` | 1 | 1 | `0` | 바닥(`y=308`)에 완전히 쓰러진 넉다운 포즈 |
| `magic` | `[25]` | 1 | 1 | `0` | 무기/성물 거양 대마법·특수기 영창 |
| `slide` | `[26]` | 1 | 1 | `0` | 저자세 고속 슬라이딩 |
| `backhop` | `[27]` | 1 | 1 | `0` | 공중 후방 회피 백홉 |
| `attack3` | `[28, 29, 30]` | 3 | 12~15 | `0` | 콤보 피니시 / 대시 강공격 (머리 위 풀스윙 내려치기) |

##### B. 일반 적과 마수 10종 (12프레임)

| 애니메이션 키 | 프레임 인덱스 | 프레임 수 | 기본 FPS | 반복 (`repeat`) | 동작 설명 |
| --- | --- | :---: | :---: | :---: | --- |
| `idle` | `[0, 1]` | 2 | 4~6 | `-1` | 대기 호흡 / 호버링 |
| `walk` | `[2, 3, 4, 5]` | 4 | 8~12 | `-1` | 보행 / 사냥개 4다리 갤럽 / 박쥐 날개짓 / 거미 8다리 보행 / 구울 질주 |
| `attack` (`attack1`~`3`, `magic`) | `[6, 7, 8]` | 3 | 10~13 | `0` | 예비 동작 → 무기 휘두름·도약 물기·급강하·독니·양손 할퀴기 → 회복 |
| `guard` | `[9]` | 1 | 1 | `0` | 방패 가드(핏빛 기사) / 공격 직전 웅크림·날개 접기 예고 |
| `hurt` | `[10]` | 1 | 1 | `0` | 피격 경직 |
| `down` | `[11]` | 1 | 1 | `0` | 바닥 넉다운 / 격파 쓰러짐 |

##### C. 인간형 보스 3종 (15프레임)

| 애니메이션 키 | 프레임 인덱스 | 프레임 수 | 기본 FPS | 반복 (`repeat`) | 동작 설명 |
| --- | --- | :---: | :---: | :---: | --- |
| `idle` | `[0, 1, 2]` | 3 | 4~6 | `-1` | 위압적 대기 호흡 / 날개·망토·일식 후광 맥동 |
| `walk` | `[3, 4, 5, 6]` | 4 | 7~10 | `-1` | 중갑 보행 / 카밀라·아슈바엘의 망토 움직임 |
| `attack` (`attack1`~`3`) | `[7, 8, 9, 10]` | 4 | 10~14 | `0` | 대검·혈검·일식대검을 휘두르는 4단계 동작 |
| `magic` | `[11]` | 1 | 2 | `0` | 광역 마법·낙뢰·운석 소환 포즈 |
| `guard` | `[12]` | 1 | 1 | `0` | 돌진/강공격 웅크림 예고 및 방어 |
| `hurt` | `[13]` | 1 | 1 | `0` | 피격 경직 / 기절 |
| `down` | `[14]` | 1 | 1 | `0` | 격파 붕괴 포즈 |
| `jump` | `[12, 8]` | 2 | 6 | `0` | 공중 도약 / 급강하(카르밀라) |

다음은 팔라딘을 같은 규격의 시트로 교체하는 예시입니다.
```json
"hero_paladin": {
  "enabled": true,
  "mode": "spritesheet",
  "path": "assets/sprites/my_custom_paladin_battle.png",
  "frameWidth": 448,
  "frameHeight": 336,
  "targetHeight": 168,
  "visualHeight": 112,
  "defaultFacing": 1,
  "originX": 0.5,
  "originY": 0.916666666667,
  "filter": "LINEAR",
  "animations": {
    "idle": { "frames": [0, 1, 2, 3], "frameRate": 6, "repeat": -1 },
    "walk": { "frames": [4, 5, 6, 7, 8, 9], "frameRate": 10, "repeat": -1 },
    "run": { "frames": [10, 11, 12, 13], "frameRate": 13, "repeat": -1 },
    "attack1": { "frames": [14, 15, 16], "frameRate": 14, "repeat": 0 },
    "attack2": { "frames": [17, 18, 19], "frameRate": 14, "repeat": 0 },
    "jump": { "frames": [20, 21], "frameRate": 5, "repeat": 0 },
    "guard": { "frames": [22], "frameRate": 1, "repeat": 0 },
    "hurt": { "frames": [23], "frameRate": 1, "repeat": 0 },
    "down": { "frames": [24], "frameRate": 1, "repeat": 0 },
    "magic": { "frames": [25], "frameRate": 1, "repeat": 0 },
    "slide": { "frames": [26], "frameRate": 1, "repeat": 0 },
    "backhop": { "frames": [27], "frameRate": 1, "repeat": 0 },
    "attack3": { "frames": [28, 29, 30], "frameRate": 13, "repeat": 0 }
  }
}
```
> 생략된 애니메이션 키는 자동으로 유사 키(`run`→`walk`, `attack`↔`attack1`, `down`→`hurt`) 또는 기본 매핑으로 폴백되며, 시트 총 프레임 수를 초과하는 인덱스는 안전하게 보정(clamp)됩니다.

---

### 4-5. 오디오 오버라이드 (`audio.bgm`, `audio.sfx`)

| 항목 | 권장 규격 |
| --- | --- |
| 포맷 | **`.ogg` (Vorbis/Opus)** 또는 **`.mp3`** (모든 주요 브라우저 호환성이 필요하면 `.mp3` 권장) |
| 샘플레이트 / 비트레이트 | 44.1kHz 또는 48kHz · BGM 128~192kbps · SFX 96~160kbps |
| 폴백 | 기존 합성음이 있는 항목은 파일 로딩 실패 시 해당 합성음으로 전환 |

#### BGM 트랙 키 (15종)
`title`, `stage`, `boss`, `stage2a`, `boss2a`, `stage2b`, `boss2b`, `stage3`, `boss3`, `stage4`, `boss4`, `shop`, `secret`, `victory`, `ending`

```json
"bgm": {
  "stage": {
    "enabled": true,
    "path": "assets/audio/bgm/stage1.mp3",
    "volume": 0.65,
    "loop": true
  }
}
```

#### 공통 효과음 키 (31종)
`swing`, `hit`, `hit_heavy`, `guard`, `parry`, `jump`, `dash`, `slide`, `backhop`, `magic`, `mega_crash`, `lightning`, `vesper_breath`, `wing`, `holy_water`, `heal`, `pickup`, `menu_tick`, `menu_open`, `boss_slam`, `boss_roar`, `go_chime`, `coin_buy`, `trap_telegraph`, `trap_trigger`, `teleport`, `door_enter`, `stun_strike`, `rising_launcher`, `weapon_equip`, `treasure_fanfare`

기본 전투 효과음은 `swing`, `magic`, `lightning`, `vesper_breath`, `wing`, `boss_slam`, `boss_roar`, `trap_telegraph`에 MP3 파일을 사용합니다. `vesper_breath`는 발사 시점부터 5초간 이어지는 소리를 넣어야 합니다. 브레스가 중단되면 자동으로 페이드아웃하며, 도중에 재개하면 해당 시점부터 재생합니다. `wing`은 날개를 한 번 내리치는 소리입니다. 두 전용 효과음에는 합성음 대체 재생이 없습니다.

```json
"sfx": {
  "hit_heavy": {
    "enabled": true,
    "path": "assets/audio/sfx/hit_heavy.ogg",
    "volume": 0.9
  }
}
```

#### 보스 등장 효과음 키 (15종)

스테이지를 불러올 때 해당 경로의 등장음만 미리 로드합니다. 기본 파일은 `public/assets/audio/sfx/entry_<ID>.mp3`입니다. 등장음을 사용할 수 없으면 공통 포효 `boss_roar`가 재생됩니다. 쌍둥이 가고일은 함께 등장하므로 두 마리를 합친 효과음이 한 번 재생됩니다.

| 스테이지 | 중간보스 및 투기장 | 스테이지 보스 |
| --- | --- | --- |
| 1 | `entry_minotaur` | `entry_malakor` |
| 2A | `entry_mimic` | `entry_lich` |
| 2B | `entry_gargoyle` | `entry_carmilla` |
| 3 | `entry_cerberus` | `entry_ignis` |
| 4 | `entry_griffin` | `entry_vesper` |
| 4B | `entry_enthralled_griffin` | `entry_ossian` |
| 홍련룡의 둥지 | — | `entry_crimson_dragon` |
| 5 | `entry_chimera` | `entry_ashvael` |

---

### 4-6. 오프닝 동영상 (`videos.opening`)

| 항목 | 권장 규격 |
| --- | --- |
| 해상도 / 비율 | **1280×720** 또는 **1920×1080** (**16:9**) |
| 포맷 / 코덱 | **MP4 (H.264 + AAC)** 기본 제공. 필요하면 `fallbackPath`에 별도 WebM 파일을 지정할 수 있습니다. |
| 지원 조작 | 스킵: `Enter` / `Space` / `Esc` / `Z` / `J` / 화면 클릭 / 게임패드 버튼 · 음소거 토글: `M` 또는 왼쪽 아래 소리 버튼 |
| 폴백 | Render에서는 배포한 커밋의 공개 GitHub 영상 파일을 먼저 사용하고 실패하면 게임 서버로 전환합니다. 자동 재생 전 3.2초간 진행이 없으면 영웅 선택 화면을 엽니다. 영상을 비활성화하면 `O`로 3D 오프닝을 볼 수 있습니다. |

```json
"videos": {
  "opening": {
    "enabled": true,
    "path": "assets/videos/opening.mp4",
    "volume": 0.85
  }
}
```

---

### 4-7. 직업별 엔딩 영상 (`videos.endings`)

직업 ID별로 오프닝과 같은 형식의 설정을 사용합니다. 최종 보스전 중 본인의 영상 한 편만 미리 준비합니다. 재생 오류가 발생하면 다시 시도할 수 있습니다. 영상을 끝까지 보거나 건너뛴 후 `O`를 누르면 다시 볼 수 있습니다. 영웅 선택 화면에서는 `E`로 선택한 영웅의 엔딩을 재생합니다.

```json
"endings": {
  "paladin": { "enabled": true, "path": "assets/videos/endings/paladin.mp4", "volume": 0.85 },
  "mercenary": { "enabled": true, "path": "assets/videos/endings/mercenary.mp4", "volume": 0.85 },
  "witchhunter": { "enabled": true, "path": "assets/videos/endings/witchhunter.mp4", "volume": 0.85 },
  "cleric": { "enabled": true, "path": "assets/videos/endings/cleric.mp4", "volume": 0.85 },
  "mage": { "enabled": true, "path": "assets/videos/endings/mage.mp4", "volume": 0.85 }
}
```

전투 대사의 MP3는 `public/assets/audio/voices/<직업 ID>/`에서 교체합니다. 영상에는 음악과 음성이 합쳐져 있으므로 대사 변경 시 [오프닝](../scripts/opening/README.md)과 [엔딩](../scripts/ending/README.md)의 해당 음향도 다시 만들어야 합니다.

---

## 5. 교체 후 확인 방법

1. **개발 서버로 즉시 확인**
   ```bash
   npm run dev
   ```
   - 브라우저에서 `http://localhost:5173/?skipIntro=1`로 접속하면 오프닝을 건너뛰고 바로 타이틀·스테이지 선택으로 진입해 배경/아이콘/스프라이트를 빠르게 테스트할 수 있습니다.
   - 오프닝 동영상을 테스트할 때는 `?skipIntro=1` 없이 `http://localhost:5173/`으로 접속하거나 타이틀 좌상단의 `[O] 오프닝` 버튼을 누르세요.

2. **타이틀 화면 빠른 점프 기능 활용**
   - 성채 앞 영웅 선택 화면에서 하단의 시작 지점을 클릭하거나 숫자 `1`~`7`로 스테이지 1, 상점, 2A, 2B, 3, 4, 5 중 하나를 선택하고 `Enter`로 시작합니다. [배경과 전신 원화 제작 기록](../scripts/heroes/selection.md)에서 선택 화면의 그림을 확인할 수 있습니다.

3. **프로덕션 빌드 & 네트워크 검증**
   ```bash
   npx tsc --noEmit
   npm run build
   npm run preview
   ```
   - 브라우저 개발자 도구(F12) → **Network** 탭에서 `manifest.json` 및 활성화한 이미지·오디오·비디오가 모두 **HTTP 200**으로 로드되는지 확인합니다.
   - **Console** 탭에 에러가 없는지 확인합니다.
   - 에셋이 반영되지 않는다면 브라우저 캐시 강력 새로고침(`Cmd+Shift+R` / `Ctrl+Shift+R`)을 실행해 주세요.
