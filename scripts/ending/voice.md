# Sister Azrael · 아즈라엘 수녀

The battle lines and the concluding prayer are original Korean performances synthesized locally. No reference recording or online speech service is required. Only the six MP3s ship as interactive voice assets. The prayer WAV is a source for the cleric ending score.

## Recording

The render used Python 3.11 on Apple silicon, `mlx-audio==0.6.12`, `mlx==0.32.5`, `transformers==5.27.1` and `soundfile==0.14.0`. Download the model including its matching `speech_tokenizer` directory.

- [`mlx-community/Qwen3-TTS-12Hz-1.7B-CustomVoice-8bit`](https://huggingface.co/mlx-community/Qwen3-TTS-12Hz-1.7B-CustomVoice-8bit/tree/41d3337e8b7f2843a75841595fc14e4b9a7a4b96) at revision `41d3337e8b7f2843a75841595fc14e4b9a7a4b96`

Set the MLX random seed immediately before each line. Supply the text and direction verbatim, preserving punctuation. Save the raw 24 kHz output as floating-point WAV before mastering. The text displayed in the game lives in `src/data/heroLines.ts`.

| Asset | Synthesis text | Direction | Seed | Temperature | Tempo | File length |
| --- | --- | --- | ---: | ---: | ---: | ---: |
| `special` | 빛이여 저희를 지켜 주소서. | A | 7612 | 0.77 | 1.0× | 1.80 s |
| `specialAlt` | 이 땅을 정화하소서. | B | 8416 | 0.73 | 1.0× | 1.47 s |
| `mega` | 어둠이여, 물러가라. | B | 116 | 0.68 | 1.0× | 1.77 s |
| `magic` | 그대에게 축복을. | C | 4501 | 0.72 | 1.05× | 1.69 s |
| `stun` | 잠드소서. | B | 116 | 0.68 | 1.0× | 0.99 s |
| `launch` | 빛의 품으로. | B | 116 | 0.68 | 1.0× | 1.24 s |
| `prayer` | 이제, 평안히 잠드소서. | D | 4213 | 0.74 | 1.0× | 2.98 s |

**A** 부드럽고 깊은 중저음의 서른다섯 살 여성 성우. 성녀가 축복을 내리듯 단정하고 다정하게, 중간에 쉬지 않고 조금 빠르게 한 호흡에 이어 말한다.

**B** A warm mature Korean female voice. Clear middle-low register, soft resonant tone, intimate and dignified. She speaks a concise, noble command as a serene saint, with radiant conviction and a calm, falling ending.

**C** A mature native Korean woman in her thirties, a warm, velvet, lower mezzo-soprano speaking register. As a holy priestess in a historical fantasy drama, she invokes a sacred blessing with quiet conviction. Gentle and dignified, rich resonance, clearly articulated in a single breath with a tender downward cadence.

**D** 三十六岁的韩国女声，标准韩语母语。温润饱满的中低音，音色柔和清澈，端庄优雅。古典奇幻剧中的圣女，极轻极柔地耳语，为逝去的灵魂祈祷。庄严，悲悯，缓慢，轻柔的气声，句尾逐渐消失。

```python
from pathlib import Path

import mlx.core as mx
from mlx_audio.tts.utils import load_model
import numpy as np
import soundfile as sf

voice = load_model(Path("model").resolve())


def take(text, direction, seed, temperature, path):
    mx.random.seed(seed)
    chunks = voice.generate_custom_voice(
        text=text, speaker="Sohee", language="korean", instruct=direction,
        temperature=temperature, top_k=44, top_p=0.95,
        repetition_penalty=1.05, max_tokens=76,
    )
    samples = np.concatenate([np.asarray(chunk.audio).ravel() for chunk in chunks])
    sf.write(path, samples, 24000, subtype="FLOAT")
```

## Mastering

- Keep approximately 20 ms before and 60 ms after the syllables. Use 4 ms and 23 ms fades at the trim points. Apply the listed FFmpeg `atempo` factors before EQ to retain the natural pitch.
- Use a gentle 76 Hz to 10.7 kHz band-pass, +1.6 dB at 166–461 Hz and +0.65 dB at 2.9–4.45 kHz. Reduce prominent sibilants in the 5–10 kHz range by up to 3.4 dB. Ride loud syllables by up to 6 dB using a 29 ms RMS envelope.
- Blend a short mono stone-room response. Use early reflections at 21, 34, 44, 58, 92 and 128 ms. Add diffuse reflections with frequency-dependent decay times of 1.27 s for lows, 1.06 s for mids and 0.65 s for highs. Keep the wet signal 19.5 dB below the voice and fade the final 180 ms. For the prayer, lower the room to −28 dB and fade the final 240 ms so the orchestral mix can supply the longer hall.
- Normalize the skill masters to approximately −16.8 LUFS integrated with soft peak control. Encode mono 24 kHz MP3 at 112 kbps with libmp3lame into `public/assets/audio/voices/cleric/`. Render the prayer separately at −19.7 LUFS as mono 48 kHz 24-bit PCM in `scripts/ending/art/prayer.wav`.
