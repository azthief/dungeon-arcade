# 《붉은 일식의 성채》 외부 에셋 교체 가이드 (ASSETS GUIDE)

이 문서는 **코드 수정 없이** `public/assets/` 폴더의 파일 교체와 `public/assets/manifest.json` 설정만으로 게임의 배경, 아이콘, 초상화, 캐릭터 스프라이트 시트, BGM/SFX 사운드, 오프닝과 엔딩 영상을 업그레이드하는 방법을 안내합니다.

---

## 1. 핵심 동작 원리 (자동 폴백 / Fallback)

- 게임 부팅 시(`BootScene` 및 오프닝 로더) `public/assets/manifest.json`을 자동으로 읽어 **`"enabled": true`** 이고 유효한 `path`가 지정된 에셋만 프리로드합니다.
- `"enabled": false`인 슬롯은 네트워크 요청을 보내지 않아 불필요한 404 로그가 발생하지 않습니다.
- `"enabled": true`로 지정했더라도 파일이 없거나 손상되었거나 브라우저가 재생할 수 없는 경우, **오류 없이 자동으로 기존 내장(프로시저럴) 그래픽·신스 사운드·Three.js 3D 오프닝으로 폴백**됩니다.

---

## 2. 폴더 구조

```text
public/assets/
├── manifest.json                 # 전체 외부 에셋 활성화/경로/메타데이터 설정 파일
├── portraits/                    # 플레이어 4직업 초상화 (기본 활성화)
│   ├── paladin.png
│   ├── mercenary.png
│   ├── witchhunter.png
│   └── cleric.png
├── backgrounds/                  # 스테이지 1~4 및 진엔딩 여명 배경 (기본 활성화)
│   ├── bg_stage1.png             # Stage 1: 폐허가 된 대성당
│   ├── bg_stage2a.png            # Stage 2A: 지하 납골당
│   ├── bg_stage2b.png            # Stage 2B: 핏빛 수도원
│   ├── bg_stage3.png             # Stage 3: 피의 용광로
│   ├── bg_stage4.png             # Stage 4: 심연의 알현실
│   └── bg_ending_dawn.png        # True Ending: 해방된 성채의 여명
├── icons/                        # 무기 4종 + 도구 4종 투명 PNG 아이콘 (기본 활성화)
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

적용 위치: 타이틀 캐릭터 선택 카드, 인게임 좌상단 HUD, 행상인 상점 상단 바, 결과/진엔딩 화면.

---

### 4-2. 스테이지 & 엔딩 배경 (`backgrounds`)

| 항목 | 권장 규격 |
| --- | --- |
| 해상도 / 비율 | **1280×720** 또는 **1920×1080** (**16:9**) |
| 포맷 | PNG 또는 WebP (용량 최적화를 원하면 WebP 권장) |
| 구도 팁 | 스테이지 배경은 하단 약 30~35% 영역에 캐릭터가 이동할 바닥/통로 구도를 두면 벨트스크롤 전투와 가장 자연스럽게 어우러집니다. |
| 필터링 | 자동 `LINEAR` |

지원 슬롯 키:
- `stage1` — Stage 1 폐허가 된 대성당 (타이틀/로비 배경 겸용)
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
- `StageTransitionScene` (행상인 상점 무기·보급품 카드)
- `BaseStageScene` HUD (좌상단 영웅 패널 장착 무기 아이콘)

---

### 4-4. 캐릭터·적·마수·보스 멀티프레임 스프라이트 시트 (`sprites`)

모든 플레이어(4직업), 일반 적·마수(8종), 보스(5종)는 **투명 배경 가로 멀티프레임 스프라이트 시트 PNG (`*_sheet.png`)**가 기본 활성화(`"enabled": true`, `"mode": "spritesheet"`)되어 있으며, 동일한 규격(또는 `manifest.json`의 `animations` 재매핑)으로 외부 에셋팩 스프라이트 시트로 즉시 교체할 수 있습니다.

| 항목 | 표준 규격 |
| --- | --- |
| 포맷 | **투명 배경 가로 스트립 스프라이트 시트 RGBA PNG** |
| 프레임 크기 | 플레이어 / 일반 적 / 마수: **128×128** · 보스: **192×192** |
| 기준점(Origin) & 바닥 정렬 | `"originX": 0.5`, `"originY": 1.0`, `"defaultFacing": 1` (우측 정면). 각 프레임의 발바닥을 `y = frameHeight - 2` (`126px` / `190px`)에 정렬하면 `walkMinY=318` 바닥 타일 및 접지 그림자와 정확히 맞물립니다. |
| 재생성 스크립트 | `node scripts/generate-sprite-sheets.mjs` (`scripts/sprite-rig-renderer.js` 기반 2D 관절 리깅 시트 재생성) |
| 고해상도 외부 시트 | 임의 프레임 크기를 쓸 경우 `"frameWidth"`, `"frameHeight"`, `"targetHeight"`, `"filter": "LINEAR"` 지정 |

지원 엔티티 키 및 기본 활성 파일 (총 17종 스프라이트 시트 + 6종 프롭/픽업):
- **플레이어 (4직업, 128×128 × 31프레임 = 3968×128)**: `hero_paladin` (`paladin_sheet.png`), `hero_mercenary` (`mercenary_sheet.png`), `hero_witchhunter` (`witchhunter_sheet.png`), `hero_cleric` (`cleric_sheet.png`)
- **일반 적 (4종, 128×128 × 12프레임 = 1536×128)**: `enemy_skeleton` (`skeleton_sheet.png`), `enemy_cultist` (`cultist_sheet.png`), `enemy_wraith` (`wraith_sheet.png`), `enemy_crimson_knight` (`crimson_knight_sheet.png`)
- **마수 & 구울 (4종, 128×128 × 12프레임 = 1536×128)**: `enemy_ghoul` (`ghoul_sheet.png`), `enemy_hellhound` (`hellhound_sheet.png`), `enemy_blood_bat` (`blood_bat_sheet.png`), `enemy_magma_spider` (`magma_spider_sheet.png`)
- **보스 (5종, 192×192 × 15프레임 = 2880×192)**: `enemy_malakor` (`boss_malakor_sheet.png`), `enemy_ossian` (`boss_ossian_sheet.png`), `enemy_carmilla` (`boss_carmilla_sheet.png`), `enemy_ignis` (`boss_ignis_sheet.png`), `enemy_ashvael` (`boss_ashvael_sheet.png`)
- **필드 프롭 / 픽업 (6종)**: `pickup_chest`, `pickup_chest_open`, `pickup_gold`, `pickup_meat`, `secret_door`, `secret_door_open`

#### 비밀문 외부 PNG 드롭인 슬롯 (`secret_door`, `secret_door_open`)

- `secret_door`: 기본/봉인 상태 고딕 석조 비밀문 (`assets/sprites/secret_door.png`, 기본 `"enabled": false` → 내장 고디테일 고딕 석조 아치 문 폴백)
- `secret_door_open`: 접근/개방 상태 빛샘 비밀문 (`assets/sprites/secret_door_open.png`, 기본 `"enabled": false` → `secret_door` 또는 내장 빛샘 프레임으로 폴백)
- 권장 규격: **투명 배경 PNG (세로 256~512px, 하단 문턱이 이미지 맨 아래에 맞닿는 구도)**, `"originX": 0.5`, `"originY": 1.0`, `"targetHeight": 138` (자동으로 `walkMinY=318` 석조 걸레받이 경계선에 정렬됩니다.)

```json
"secret_door": {
  "enabled": true,
  "mode": "single",
  "path": "assets/sprites/secret_door.png",
  "targetHeight": 138,
  "originX": 0.5,
  "originY": 1.0,
  "filter": "LINEAR"
},
"secret_door_open": {
  "enabled": true,
  "mode": "single",
  "path": "assets/sprites/secret_door_open.png",
  "targetHeight": 138,
  "originX": 0.5,
  "originY": 1.0,
  "filter": "LINEAR"
}
```

#### 표준 스프라이트 시트 프레임 인덱스 표

##### A. 플레이어 4직업 (`128×128 × 31프레임`)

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
| `down` | `[24]` | 1 | 1 | `0` | 바닥(`y=126`)에 완전히 쓰러진 넉다운 포즈 |
| `magic` | `[25]` | 1 | 1 | `0` | 무기/성물 거양 대마법·특수기 영창 |
| `slide` | `[26]` | 1 | 1 | `0` | 저자세 고속 슬라이딩 |
| `backhop` | `[27]` | 1 | 1 | `0` | 공중 후방 회피 백홉 |
| `attack3` | `[28, 29, 30]` | 3 | 12~15 | `0` | 콤보 피니시 / 대시 강공격 (머리 위 풀스윙 내려치기) |

##### B. 일반 적 4종 & 마수/구울 4종 (`128×128 × 12프레임`)

| 애니메이션 키 | 프레임 인덱스 | 프레임 수 | 기본 FPS | 반복 (`repeat`) | 동작 설명 |
| --- | --- | :---: | :---: | :---: | --- |
| `idle` | `[0, 1]` | 2 | 4~6 | `-1` | 대기 호흡 / 호버링 |
| `walk` | `[2, 3, 4, 5]` | 4 | 8~12 | `-1` | 보행 / 사냥개 4다리 갤럽 / 박쥐 날개짓 / 거미 8다리 보행 / 구울 질주 |
| `attack` (`attack1`~`3`, `magic`) | `[6, 7, 8]` | 3 | 10~13 | `0` | 예비 동작 → 무기 휘두름·도약 물기·급강하·독니·양손 할퀴기 → 회복 |
| `guard` | `[9]` | 1 | 1 | `0` | 방패 가드(핏빛 기사) / 공격 직전 웅크림·날개 접기 예고 |
| `hurt` | `[10]` | 1 | 1 | `0` | 피격 경직 |
| `down` | `[11]` | 1 | 1 | `0` | 바닥 넉다운 / 격파 쓰러짐 |

##### C. 보스 5종 (`192×192 × 15프레임`)

| 애니메이션 키 | 프레임 인덱스 | 프레임 수 | 기본 FPS | 반복 (`repeat`) | 동작 설명 |
| --- | --- | :---: | :---: | :---: | --- |
| `idle` | `[0, 1, 2]` | 3 | 4~6 | `-1` | 위압적 대기 호흡 / 날개·망토·일식 후광 맥동 |
| `walk` | `[3, 4, 5, 6]` | 4 | 7~10 | `-1` | 중갑 보행 / 리치 부유 / 카르밀라·아슈바엘 날개짓 보행 |
| `attack` (`attack1`~`3`) | `[7, 8, 9, 10]` | 4 | 10~14 | `0` | 거대 대검·지팡이·혈검·용암해머·일식대검 4단계 풀스윙 |
| `magic` | `[11]` | 1 | 2 | `0` | 광역 마법·낙뢰·운석 소환 포즈 |
| `guard` | `[12]` | 1 | 1 | `0` | 돌진/강공격 웅크림 예고 및 방어 |
| `hurt` | `[13]` | 1 | 1 | `0` | 피격 경직 / 기절 |
| `down` | `[14]` | 1 | 1 | `0` | 격파 붕괴 포즈 (`y=190` 정렬) |
| `jump` | `[12, 8]` | 2 | 6 | `0` | 공중 도약 / 급강하(카르밀라) |

외부 에셋팩 시트로 교체할 때 예시:
```json
"hero_paladin": {
  "enabled": true,
  "mode": "spritesheet",
  "path": "assets/sprites/my_custom_paladin_sheet.png",
  "frameWidth": 128,
  "frameHeight": 128,
  "targetHeight": 104,
  "defaultFacing": 1,
  "originX": 0.5,
  "originY": 1.0,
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
    "down": { "frames": [24], "frameRate": 1, "repeat": 0 }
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
| 폴백 | 파일이 없거나 디코딩 실패 시 기존 Web Audio 신스 BGM/SFX로 자동 전환 |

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

#### SFX 효과음 키 (29종)
`swing`, `hit`, `hit_heavy`, `guard`, `parry`, `jump`, `dash`, `slide`, `backhop`, `magic`, `mega_crash`, `lightning`, `holy_water`, `heal`, `pickup`, `menu_tick`, `menu_open`, `boss_slam`, `boss_roar`, `go_chime`, `coin_buy`, `trap_telegraph`, `trap_trigger`, `teleport`, `door_enter`, `stun_strike`, `rising_launcher`, `weapon_equip`, `treasure_fanfare`

```json
"sfx": {
  "hit_heavy": {
    "enabled": true,
    "path": "assets/audio/sfx/hit_heavy.ogg",
    "volume": 0.9
  }
}
```

---

### 4-6. 오프닝 동영상 (`videos.opening`)

| 항목 | 권장 규격 |
| --- | --- |
| 해상도 / 비율 | **1280×720** 또는 **1920×1080** (**16:9**) |
| 포맷 / 코덱 | **MP4 (H.264 + AAC)** 기본 제공. 필요하면 `fallbackPath`에 별도 WebM 파일을 지정할 수 있습니다. |
| 지원 조작 | 스킵: `Enter` / `Space` / `Esc` / `Z` / `J` / 화면 클릭 / 게임패드 버튼 · 음소거 토글: `M` 또는 왼쪽 아래 소리 버튼 |
| 폴백 | `"enabled": false`이거나 파일 로드·재생 실패 시, 또는 탭이 보이는 동안 6.5초 이상 재생이 멈춘 경우 자동으로 **Three.js 3D 오프닝**이 재생됩니다. |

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

직업 ID별로 오프닝과 같은 형식의 설정을 사용합니다. 5스테이지를 클리어한 시점에 본인의 영상 한 편만 불러옵니다. 영상이 비활성 상태이거나 재생에 실패하면 후일담과 전투 기록으로 넘어갑니다. 영상을 끝까지 보거나 건너뛴 후 `O`를 누르면 다시 볼 수 있습니다.

```json
"endings": {
  "paladin": { "enabled": true, "path": "assets/videos/endings/paladin.mp4", "volume": 0.85 },
  "mercenary": { "enabled": true, "path": "assets/videos/endings/mercenary.mp4", "volume": 0.85 },
  "witchhunter": { "enabled": true, "path": "assets/videos/endings/witchhunter.mp4", "volume": 0.85 },
  "cleric": { "enabled": true, "path": "assets/videos/endings/cleric.mp4", "volume": 0.85 }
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
   - 오프닝 동영상을 테스트할 때는 `?skipIntro=1` 없이 `http://localhost:5173/`으로 접속하거나 타이틀 좌상단의 `[O] 오프닝 다시 보기` 버튼을 누르세요.

2. **타이틀 화면 빠른 점프 기능 활용**
   - 타이틀 화면 하단 스테이지 선택 바에서 `ST 1 · 대성당`, `행상인 상점`, `ST 2A · 납골당`, `ST 2B · 수도원`, `ST 3 · 용광로`, `ST 4 · 알현실`을 클릭해 각 스테이지 배경과 아이콘을 즉시 확인할 수 있습니다.

3. **프로덕션 빌드 & 네트워크 검증**
   ```bash
   npx tsc --noEmit
   npm run build
   npm run preview
   ```
   - 브라우저 개발자 도구(F12) → **Network** 탭에서 `manifest.json` 및 활성화한 이미지·오디오·비디오가 모두 **HTTP 200**으로 로드되는지 확인합니다.
   - **Console** 탭에 에러가 없는지 확인합니다.
   - 에셋이 반영되지 않는다면 브라우저 캐시 강력 새로고침(`Cmd+Shift+R` / `Ctrl+Shift+R`)을 실행해 주세요.
