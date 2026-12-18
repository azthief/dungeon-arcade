# 붉은 일식의 성채 오프닝 제작 안내

게임은 완성된 [opening.mp4](../../public/assets/videos/opening.mp4)를 읽습니다. 플레이할 때 영상 제작 도구를 설치할 필요는 없습니다. 원본 초상화와 다섯 영웅의 음성은 `public/assets`에서 그대로 읽습니다. 오프닝 전용 원화만 `art/`에 따로 두었습니다.

| 구간 | 장면 | 사용한 자료 |
| --- | --- | --- |
| 0–6초 | 일식과 아슈바엘의 각성 | `art/castle.webp`, 기존 `stillcut_ashvael_demon.png` |
| 6–9.5초 | 세르 바렌 | `paladin.png`, `paladin.webp`, `paladincut.webp`, `specialAlt.mp3` |
| 9.5–13초 | 카르그 | `mercenary.png`, `mercenary.webp`, `mercenarycut.webp`, `special.mp3` |
| 13–16.5초 | 실비아 노크트 | `witchhunter.png`, `witchhunter.webp`, `witchhuntercut.webp`, `special.mp3` |
| 16.5–20초 | 아즈라엘 수녀 | `cleric.png`, `cleric.webp`, `clericcut.webp`, `special.mp3` |
| 20–22.25초 | 대마법사 레오니스 | `portraits/mage.png`, `procession/mage.webp`, `mage/special.mp3` |
| 22.25–24초 | 다섯 영웅이 성채로 향하는 장면 | `art/party.webp`, `procession/mage.webp` |
| 24–27초 | 봉인이 풀리는 성당 문 | `nave-shot.js`와 `nave-art.js`에서 생성한 Three.js 장면 72프레임 |
| 27–32초 | 타이틀 | `opening.js`의 일식 문양과 한글 제호 |

영웅별로 원본 눈매, 기술 준비, 발동 장면을 이어 붙인 모션 코믹 형식입니다. 카메라와 조명, 입자, 번개, 마법진은 프레임별로 그립니다. `score.py`에서 음악과 효과음을 합성한 뒤 기존 한국어 기술 대사를 섞습니다. 타격음은 198, 282, 366, 450, 534번 프레임에 맞췄습니다.

32초 분량의 배포용 영상은 1920×1080 원본 프레임에서 초당 24프레임으로 인코딩합니다. H.264 고화질 가변 비트레이트와 48 kHz AAC 스테레오 음성을 사용합니다. MP4 색인을 파일 앞부분에 두고, 다섯 영웅이 등장하는 시점과 최대 2초 간격으로 키프레임을 넣어 재생과 탐색이 빠르게 시작되도록 했습니다.

## 다시 렌더링하기

프로젝트 루트에서 `npm install`을 마친 뒤 아래 명령을 실행하세요. 제작 환경은 Node 26, Chrome, Python 3와 NumPy, libx264와 AAC를 지원하는 FFmpeg 및 ffprobe입니다. Chrome이 기본 경로에 없다면 `CHROME_PATH`에 실행 파일 경로를 지정하세요. 글꼴은 나눔명조와 Baskerville을 우선 사용하며 운영체제에 따라 대체 글꼴이 적용됩니다.

```sh
python3 scripts/opening/score.py
node scripts/opening/nave.mjs
node scripts/opening/render.mjs
sh scripts/opening/encode.sh
```

중간 산출물은 `.cache/opening/`에 생성됩니다. 렌더링과 인코딩 중 약 1 GB의 여유 공간이 필요합니다. 마지막 명령은 영상과 음향을 검증한 후 배포용 파일을 교체합니다. 스틸을 검토하려면 `node scripts/opening/render.mjs 165 259 347 434 517 560`처럼 0부터 767 사이의 프레임 번호를 지정하세요.

## 원화 제작 기록

게임 내 초상화를 참조해 내장 이미지 생성 도구로 오프닝 전용 원화 10장을 제작했습니다. [입력 문구와 참조 순서](prompts.md)를 함께 보관합니다. 원화가 이미 포함돼 있으므로 다시 렌더링할 때 이미지 생성 서비스가 필요하지 않습니다.
