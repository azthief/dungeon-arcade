# 《붉은 일식의 성채》 외부 에셋 교체 가이드 (ASSETS GUIDE)

이 문서는 **코드 수정 없이** `public/assets/` 폴더의 파일 교체와 `public/assets/manifest.json` 설정만으로 게임의 배경, 아이콘, 초상화, 캐릭터 스프라이트 시트, BGM/SFX 사운드, 오프닝 동영상을 업그레이드하는 방법을 안내합니다.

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
└── videos/                       # 오프닝 동영상 오버라이드 (opening.mp4 / opening.webm)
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
    "opening": { ... }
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

### 4-4. 캐릭터·적·보스 스프라이트 시트 (`sprites`)

| 항목 | 권장 규격 |
| --- | --- |
| 포맷 | **투명 배경 가로(또는 그리드) 스프라이트 시트 PNG** |
| 기본 프레임 크기 | 플레이어 / 일반 적 / 마수: **112×112** · 보스: **168×168** |
| 고해상도 시트 | 더 큰 프레임(예: 256×256)을 쓸 경우 `"scale": 0.45`, `"filter": "LINEAR"` 지정 가능 |
| 기준점(Origin) | 기본 `"originX": 0.46`, `"originY": 0.92` (캐릭터 발바닥 중앙) |

지원 엔티티 키:
- **플레이어 (4직업)**: `hero_paladin`, `hero_mercenary`, `hero_witchhunter`, `hero_cleric`
- **일반 적 / 마수 (8종)**: `enemy_skeleton`, `enemy_cultist`, `enemy_wraith`, `enemy_ghoul`, `enemy_crimson_knight`, `enemy_hellhound`, `enemy_blood_bat`, `enemy_magma_spider`
- **보스 (5종)**: `enemy_malakor`, `enemy_ossian`, `enemy_carmilla`, `enemy_ignis`, `enemy_ashvael`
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

#### 기본 18프레임 규격 (`animations` 생략 시 자동 적용)

| 애니메이션 키 | 기본 프레임 인덱스 | FPS | 반복 (`repeat`) | 용도 |
| --- | --- | --- | --- | --- |
| `idle` | `[0, 1]` | 4 | `-1` (무한) | 대기 |
| `walk` | `[2, 3, 4, 5]` | 9 | `-1` (무한) | 이동 |
| `attack1` | `[6, 7]` | 14 | `0` | 콤보 1타 |
| `attack2` | `[8, 9]` | 14 | `0` | 콤보 2타 |
| `attack3` | `[10, 11]` | 12 | `0` | 콤보 3·4타 / 피니시 |
| `jump` | `[12]` | 1 | `0` | 점프 / 공중 |
| `guard` | `[13]` | 1 | `0` | 가드 / 방패 막기 |
| `hurt` | `[14]` | 1 | `0` | 피격 / 경직 |
| `magic` | `[15]` | 1 | `0` | 대마법 / 특수기 |
| `slide` | `[16]` | 1 | `0` | 슬라이딩 회피 |
| `backhop` | `[17]` | 1 | `0` | 백스텝 / 백홉 |

커스텀 프레임 수/구성을 사용할 때 예시:
```json
"hero_paladin": {
  "enabled": true,
  "path": "assets/sprites/hero_paladin.png",
  "frameWidth": 128,
  "frameHeight": 128,
  "filter": "NEAREST",
  "scale": 0.9,
  "originX": 0.5,
  "originY": 0.92,
  "animations": {
    "idle": { "frames": [0, 1, 2, 3], "frameRate": 6, "repeat": -1 },
    "walk": { "frames": [4, 5, 6, 7, 8, 9], "frameRate": 10, "repeat": -1 },
    "attack1": { "frames": [10, 11, 12], "frameRate": 15, "repeat": 0 }
  }
}
```
> 생략된 애니메이션 키는 기본 프레임 매핑을 사용하며, 시트의 총 프레임 수를 초과하는 인덱스는 마지막 프레임으로 자동 보정(clamp)되어 크래시가 발생하지 않습니다.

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
| 포맷 / 코덱 | **MP4 (H.264 + AAC)** 주 경로 + **WebM (VP9/AV1 + Opus)** 보조 경로(`fallbackPath`) |
| 지원 조작 | 스킵: `Enter` / `Space` / `Esc` / `Z` / `J` / 화면 클릭 / 게임패드 버튼 · 음소거 토글: `M` 또는 좌상단 오디오 버튼 |
| 폴백 | `"enabled": false`이거나 파일 로드·재생 실패(또는 4초 내 미로딩) 시 자동으로 **Three.js 3D 오프닝**이 재생됩니다. |

```json
"videos": {
  "opening": {
    "enabled": true,
    "path": "assets/videos/opening.mp4",
    "fallbackPath": "assets/videos/opening.webm",
    "volume": 0.85
  }
}
```

---

## 5. 교체 후 확인 방법

1. **개발 서버로 즉시 확인**
   ```bash
   npm run dev
   ```
   - 브라우저에서 `http://localhost:5173/?skipIntro=1`로 접속하면 오프닝을 건너뛰고 바로 타이틀·스테이지 선택으로 진입해 배경/아이콘/스프라이트를 빠르게 테스트할 수 있습니다.
   - 오프닝 동영상을 테스트할 때는 `?skipIntro=1` 없이 `http://localhost:5173/`으로 접속하거나 타이틀 좌상단의 `▶ [O] INTRO 다시보기` 버튼을 누르세요.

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
