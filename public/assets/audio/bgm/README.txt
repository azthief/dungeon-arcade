이 폴더에 스테이지/보스/타이틀/엔딩 BGM 오디오 파일(.ogg 또는 .mp3)을 넣은 뒤,
public/assets/manifest.json 의 "audio.bgm" 항목에서 해당 트랙의 "enabled": true 와 "path"를 설정하세요.

파일이 없거나 로드에 실패하면 기존 Web Audio 내장 신스 BGM으로 자동 폴백됩니다.
자세한 내용은 docs/ASSETS_GUIDE.md 문서를 참고하세요.
