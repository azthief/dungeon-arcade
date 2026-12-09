이 폴더에 전투/UI 효과음 파일(.ogg 또는 .mp3)을 넣은 뒤,
public/assets/manifest.json 의 "audio.sfx" 항목에서 해당 SFX 키의 "enabled": true 와 "path"를 설정하세요.

파일이 없거나 로드에 실패하면 기존 Web Audio 내장 효과음으로 자동 폴백됩니다.
자세한 내용은 docs/ASSETS_GUIDE.md 문서를 참고하세요.
