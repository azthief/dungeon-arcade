#!/usr/bin/env python3
"""Opening film score. Run python3 scripts/opening/score.py with NumPy and ffmpeg.

The only recordings are the game's five voice clips. The instruments, foley
and stereo hall are synthesized here at 48 kHz, with a fixed performance seed.
All cue points are in picture seconds. Notes use MIDI numbers (D4 = 62).
"""
from pathlib import Path
import math
import subprocess

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
OUTPUT = ROOT / '.cache/opening/score.wav'
RATE = 48000
N = 32 * RATE
TAU = 2 * math.pi
rng = np.random.default_rng(131701)
music, rhythm, effects, dialogue = [np.zeros((N, 2)) for _ in range(4)]


def clock(seconds):
    return np.arange(round(seconds * RATE)) / RATE


def amp(db):
    return 10 ** (db / 20)


def db(x):
    return 20 * np.log10(np.maximum(x, 1.e-9))


def rms(x):
    return np.sqrt(np.mean(x * x))


def unit(x):
    return x / max(1.e-8, rms(x))


def hz(note):
    return 440 * 2 ** ((note - 69) / 12)


def shape(t, *points):
    position, value = zip(*points)
    return np.interp(t, position, value)


def smooth(x):
    x = np.clip(x, 0, 1)
    return x*x*(3-2*x)


def mix(bus, when, sample, level, pan=0):
    start = round(when * RATE)
    end = min(N, start + len(sample))
    if end <= max(0, start):
        return
    sample = sample[max(0, -start):end-start] * amp(level)
    if np.isscalar(pan):
        pan = float(np.clip(pan, -.95, .95))
    else:
        pan = pan[max(0, -start):end-start]
    for ch in (0, 1):
        bus[max(start, 0):end, ch] += sample * np.sqrt(1 + (2 * ch - 1) * pan)


def band(size, lo, hi, tilt=0):
    """Aperiodic noise, band-limited with gentle skirts at either edge."""
    n = 1 << (size - 1).bit_length()
    f = np.maximum(1, np.fft.rfftfreq(n, d=1/RATE))
    response = (f / 1000)**tilt / np.sqrt((1 + (lo/f)**8) * (1 + (f/hi)**8))
    return unit(np.fft.irfft(np.fft.rfft(rng.normal(size=n)) * response)[:size])


# Harmonic body resonances. Blend two independent pressure ranges of the
# same vibrating column/string, keeping phases aligned as brightness moves.
def tables(fundamental, part):
    k = np.arange(1, min(int(15600/fundamental), 120) + 1)
    f = k * fundamental

    def resonance(center, width):
        return np.exp(-.5 * ((f - center) / width)**2)

    if part == 'strings':
        low = fundamental < 230
        body = (.44 + 1.1 * resonance(244 if low else 475, 84)
                + .9 * resonance(477 if low else 730, 113)
                + .48 * resonance(1170, 260) + .96 * resonance(2590, 490))
        # Dips in the series where the bow contacts a nodal point.
        spectrum = body * (.6 + np.abs(np.sin(k * rng.uniform(.24, .39)))) / k**.86
        cutoff = 2350 if low else 3300
    elif part in ('horn', 'brass'):
        flare = part == 'brass'
        spectrum = (.54 + resonance(515, 215) + .67 * resonance(940, 275)) / k**(.55 if flare else .8)
        spectrum[0] *= .45 if flare else .75
        cutoff = 2200 if flare else 1060
    elif part == 'choir':
        mouth = rng.uniform(.94, 1.06)
        spectrum = (.17 + 2.6 * resonance(680*mouth, 95) + 1.65 * resonance(1130*mouth, 99)
                    + 1.55 * resonance(2660*mouth, 146) + resonance(3220*mouth, 153)) / k**1.02
        cutoff = 3900
    else:
        spectrum = np.zeros(len(k))
        spectrum[:8] = [1, .54, .23, .16, .08, .11, .02, .045]
        cutoff = 3000
    spectrum = spectrum * rng.uniform(.85, 1.15, len(k))
    phase = rng.uniform(-math.pi, math.pi, len(k))
    if part in ('horn', 'brass'):
        phase *= .37
    result = []
    for pressure in (.44, 1.35):
        harmonics = np.zeros(2049, complex)
        harmonics[k] = spectrum * np.exp(1j*phase) / np.sqrt(1 + (f / (cutoff * pressure))**5)
        result.append(unit(np.fft.irfft(harmonics)))
    return result


def play(part, note, when, duration, level, pan=0, short=False, swell=0):
    """A section with independent bow/breath changes, timing and tuning."""
    count, attack, release, drift, vibrato, width = {
        'strings': (5, .108, .145, 5, 9, .39),
        'horn': (3, .088, .145, 3, 3.8, .28),
        'brass': (3, .065, .13, 4.1, 2.1, .24),
        'choir': (7, .22, .21, 7, 11, .59),
        'organ': (2, .055, .099, .75, .12, .16),
    }[part]
    if short:
        attack, release = (.015, .068) if part == 'strings' else (.029, .109)
        count = min(3, count)
    attack = min(attack, .38 * duration)
    pre = min(.68*attack, .078)
    t = clock(duration + release + pre)
    progress = np.minimum(1, t / (duration + pre))
    tail = smooth((t[-1] - t) / release)
    departure = np.exp(-t/.044)
    pressure = shape(progress, (0, .52), (.75, .97), (1, .67))
    if short:
        pressure = .27 + .73 * np.exp(-t / (.46 * duration))
        tail *= np.exp(-1.58 * progress)
    elif swell:
        tail *= amp(swell * (smooth(progress) - 1))
    section = np.zeros((len(t), 2))
    for i in range(count):
        knots = np.arange(0, t[-1]+.22, .22)
        cents = rng.normal() * drift + np.interp(t, knots, rng.normal(0, drift*.6, len(knots)))
        cents += (rng.normal() * 6 - (11 if part in ('horn', 'brass') else 0)) * departure
        tremolo = np.sin(TAU*t*rng.uniform(4.9, 6.1) + rng.uniform(-3, 3))
        cents += tremolo * vibrato * smooth(t/.25)
        freq = hz(note)
        cycle = (np.cumsum((freq/RATE) * np.exp2(cents/1200)) + rng.random()) % 1
        index = cycle * 4096
        left = index.astype('i4')
        right = (left + 1) % 4096
        frac = index - left
        dark, bright = tables(freq, part)
        color = pressure * ((.3 + .7 * smooth(t/attack)) * rng.uniform(.8, 1))
        a = dark[left] + frac * (dark[right] - dark[left])
        b = bright[left] + frac * (bright[right] - bright[left])
        tone = a + (b - a) * color
        delay = rng.uniform(0., attack*.4)
        bow = smooth((t-delay) / (attack * rng.uniform(.72, 1.15)))
        tone *= bow * (1 + .044*tremolo)
        if part in ('strings', 'choir'):
            tone *= 1 + .085*np.sin(TAU*t*rng.uniform(1.6, 2.8) + 3.1*i)
        pos = np.clip(pan + width * (2*i/(count-1)-1), -.91, .91)
        section[:, 0] += tone * math.sqrt(1-pos)
        section[:, 1] += tone * math.sqrt(1+pos)
    section = unit(section)
    if part != 'organ':
        bow = part == 'strings'
        air = band(len(t), 850, 5900 if bow else 2700)
        air *= smooth(t / .009) * ((.034 if bow else .018) + departure * (.24 if bow else .082))
        section += air[:, None]
    # Fast strokes should keep their initial weight even when very short.
    for ch in (0, 1):
        mix_channel = section[:, ch] * amp(level) * tail
        start = round((when - pre) * RATE)
        end = min(start + len(t), N)
        music[max(0, start):end, ch] += mix_channel[max(0, -start):end-start]


def chord(part, notes, when, duration, level, swell=0):
    for i, note in enumerate(notes):
        pos = (.31, .09, -.41, .45, -.51)[i % 5]
        play(part, note, when, duration, level - i*.55, pos, swell=swell)


def call(notes, level, doubled=False):
    for at, pitch, length in notes:
        play('horn', pitch, at, length, level, -.22, swell=2.7 if length > .7 else 0)
        if doubled:
            play('strings', pitch+12, at+.016, length, level-3.8, -.41, swell=2)


def toll(when, pitch, level, pan=0, length=4., little=False):
    """Hang the bell partials from hum to octave nominal, each with its own decay."""
    t = clock(length)
    f = hz(pitch)
    partials = ((.5, .54, 1.8), (1, .89, 2.3), (1.196, .36, 1.2), (1.505, .29, 1.24),
                (2.001, .67, 1.55), (2.675, .15, .72), (3.024, .24, .8),
                (4.11, .14, .43), (5.38, .085, .33), (6.626, .059, .21))
    for side in (-1, 1):
        wave = np.zeros(len(t))
        for ratio, gain, decay in partials:
            freq = f*ratio + side*ratio*.53
            wave += gain*np.sin(TAU*freq*t + rng.random()*3) * np.exp(-t/decay*(2.3 if little else 1))
        wave += .23 * band(len(t), 900, 4800) * np.exp(-90*t)
        mix(music, when, wave * smooth(t/.005) * smooth((length-t)/.46), level-3, pan + .33*side)


def drum(at, pitch, level, pan=0, boom=False):
    """Stretched membranes, wooden rim, an inharmonic shell and a low echo."""
    t = clock(1.46 if boom else .71)
    pulse = TAU * pitch * t + 11 * (1-np.exp(-66*t))
    signal = np.zeros_like(t)
    for ratio, gain, decay in ((1, 1., 4.7), (1.51, .47, 7.1), (2.17, .34, 10.4),
                               (2.92, .235, 16), (4.08, .19, 18), (5.26, .12, 21)):
        signal += gain*np.sin(pulse*ratio + rng.random()*3) * np.exp(-t*decay*(1 if boom else 1.73))
    signal += band(len(t), 94, 860) * np.exp(-14*t)*.54
    signal += band(len(t), 460, 4800) * np.exp(-59*t)*.23
    mix(rhythm, at, signal * smooth(t/.0016) * smooth((t[-1]-t)/.04), level, pan)


def crash(at, level, pan):
    t = clock(2.7)
    wash = band(len(t), 2900, 12700, -.4)
    for _ in range(23):
        freq = rng.uniform(980, 8100)
        wash += .08 * np.sin(TAU * freq * t + rng.uniform(0, 6))
    wash *= (.7 + .3 * np.cos(54*t)**2) * np.exp(-1.74*t)
    mix(rhythm, at, wash*smooth(t/.009)*smooth((t[-1]-t)/.18), level, pan)


def gust(at, length, level, pan=0, high=1900):
    t = clock(length)
    u = t/length
    air = band(len(t), 130, high) * u**2 + .74 * band(len(t), 61, 451)
    air *= smooth(u)**2 * smooth((1-u)*8)
    mix(effects, at-length*.9, air, level, pan*(2*u-1))


def blow(at, level):
    drum(at, 43, level, boom=True)
    drum(at+.026, 74, level-4, -.47)
    drum(at+.061, 101, level-7, .62)
    t = clock(1.9)
    tail = np.sin(TAU*34*t + 15*(1-np.exp(-t*23))) + .39*band(len(t), 36, 114)
    mix(effects, at+.033, tail*np.exp(-3.7*t)*smooth(t/.025)*smooth((t[-1]-t)/.18), level-2)


def steel(at, level, pitch, pan=0):
    t = clock(1.5)
    wave = np.zeros(len(t))
    for i, ratio in enumerate([1, 1.64, 2.15, 2.96, 3.23, 4.71, 7.88]):
        wave += .6 * np.sin(TAU*pitch*ratio*t) * np.exp(-t*(3.2+i*1.25)) / (1 + .26*i)
    wave += .75*band(len(t), 2200, 8700) * np.exp(-38*t)
    mix(effects, at, wave*smooth(t/.0009)*smooth((t[-1]-t)/.22), level, pan)


def sparks(at, length, count, level):
    for _ in range(count):
        t = clock(rng.uniform(.012, .092))
        freq = rng.uniform(640, 7800)
        crackle = np.sin(TAU*freq*t) + band(len(t), 980, 8680)
        envelope = smooth(t/.0005) * np.exp(-6*t/t[-1])
        mix(effects, at + rng.random()*length, crackle*envelope, level-rng.random()*12, rng.uniform(-.9, .9))


def eclipse():
    # An incomplete horn call. The E-flat of the awakening hangs over a D pedal.
    toll(.10, 50, -24.5, -.16, 5.4)
    chord('organ', [38, 45, 50], .04, 3.45, -33, 5)
    chord('strings', [50, 57, 64], .13, 3.29, -37, 8)
    chord('choir', [57, 65], .56, 2.93, -36, 8)
    call([(.61, 50, .69), (1.34, 53, .68), (2.03, 57, 1.31)], -30.7)
    drum(.17, 49, -22, .13, True)
    drum(2.98, 67, -24, .35)
    gust(3.49, 1.14, -26, -.7)
    blow(3.50, -16)
    chord('brass', [26, 38, 45, 51], 3.50, 1.18, -27.7)
    chord('strings', [63, 69, 75], 3.48, 1.05, -33, 1)
    chord('brass', [33, 45, 52], 4.66, 1.13, -31.4, 4)
    chord('choir', [55, 61, 64], 4.64, 1.20, -35, 6)
    for i, pitch in enumerate([76, 75, 73, 70, 69, 67, 64, 61]):
        play('strings', pitch, 4.75+i*.139, .14, -34+i*.70, -.36, short=True)
    for i in range(7):
        drum(5.04+(.88*(i/6)**.75), 97 if i % 2 else 121, -30+i*1.4, .32 if i % 2 else -.29)
    gust(6, .86, -24, .53, 4400)

    # Fire, tower wind and an unvoiced growl turning into a pitched rumble.
    t = clock(6.34)
    for side in [-1, 1]:
        wind = band(len(t), 48, 346, -.23) + .22 * band(len(t), 495, 2600)
        wind *= (.73+.22*np.sin(t*5+side)) * smooth(t/.38) * smooth((6.34-t)/1.1)
        mix(effects, 0, wind, -38, .77*side)
    sparks(.18, 3.3, 127, -33)
    t = clock(2.04)
    glottis = TAU/RATE * np.cumsum(68 - 21*t + 3.7*np.sin(34*t) + 5.5*band(len(t), 11, 91))
    growl = (np.sin(glottis) + .69*np.sin(2*glottis) + .31*np.sin(4.05*glottis)
             + .16*np.sin(10.12*glottis) + .38*band(len(t), 122, 875))
    growl *= shape(t, (0,0), (.24,.7), (.58,1), (1.43,.69), (2.04,0)) * (.76+.24*np.sin(t*42))
    mix(effects, 3.57, growl, -24.5)


# Seven beats per hero. The offbeat impact follows
# the last consonant. In each bar the strings pass a reply to the horns.
HEROES = (
    # actor, clip, bass, voicing, short bow figures, main line, reply
    ('paladin', 'specialAlt', 38, [50, 57, 65, 69],
     [50, 57, 62, 57, 50, 57, 62, 64, 62], [62, 57, 62, 64], [65, 69, 67]),
    ('mercenary', 'special', 34, [46, 53, 62, 65],
     [46, 53, 58, 62, 46, 53, 58, 60, 62], [65, 62, 58, 60], [62, 65, 69]),
    ('witchhunter', 'special', 31, [43, 50, 58, 65],
     [43, 50, 55, 58, 50, 55, 58, 62, 65], [67, 62, 65, 67], [70, 69, 67]),
    ('cleric', 'special', 33, [45, 52, 57, 64],
     [45, 52, 57, 62, 45, 52, 57, 61, 64], [69, 64, 62, 61], [64, 61, 57]),
)


def procession():
    for index, (_, _, bass, pad, figure, theme, answer) in enumerate(HEROES):
        at = 6 + index*3.5
        cut = at + .70
        strike = at + 2.25
        drum(at, 50, -17, boom=True)
        if index == 0:
            crash(at, -34, -.44)
        gust(cut, .42, -34, .77 if index % 2 else -.77)
        chord('strings', pad, at, 3.43, -32.5, 1.5)
        play('organ', bass, at, 3.42, -32.5)
        play('brass', bass+12, at, .47, -27.5, .22)
        call([(at+i, pitch, duration) for pitch, i, duration in
              zip(theme, (0, .75, 1.25, 1.75), (.7, .47, .46, .44))], -27.8)
        for j, pitch in enumerate(figure):
            gain = -29 if j in (0, 4, 6) else -34
            play('strings', pitch, at+.25*j, .176, gain, .29, short=True)
            if j in (0, 2, 3, 4, 6, 7, 8):
                play('strings', pitch+12, at+.25*j+.006, .135, gain-5, -.39, short=True)
        for offset, size, level in ((.71, 89, -25), (1., 112, -28), (1.5, 74, -25),
                                    (2., 100, -26), (2.97, 94, -25), (3.23, 115, -27)):
            drum(at+offset, size, level, -.24 if offset < 1 else .36)

        # Bring the low brass and high desks back in for the reveal.
        play('brass', bass, strike, .98, -26.5, .17)
        play('brass', bass+7, strike, .80, -30.5, .25)
        call([(strike + offset, pitch, span)
              for pitch, offset, span in zip(answer, (0, .5, 1.), (.46, .46, .21))], -24.8, doubled=True)
        for j in (0, 2, 3, 4):
            play('strings', pad[0], strike+.25*j, .155, -28 if not j else -33, .19, short=True)

        blow(strike, -15)
        gust(strike, .37, -21.8, .81 if index in (0, 3) else -.81, 4510)
        if index == 0:
            steel(cut, -30, 913, .34)
            steel(strike, -22, 585, -.26)
            steel(strike+.046, -28, 878, .52)
            sparks(strike, .44, 24, -26)
        elif index == 1:
            t = clock(.88)
            flame = band(len(t), 71, 514) + .36*band(len(t), 1600, 7600)
            mix(effects, strike-.015, flame*smooth(t/.036)*np.exp(-t*5), -22)
            steel(strike, -25, 226, .18)
            sparks(strike, .91, 75, -25)
        elif index == 2:
            # Snap, branching discharges and a distant answer.
            for j, offset in enumerate([0, .029, .066, .135, .33]):
                t = clock(.46)
                flash = band(len(t), 240, 7800, -.25) * np.exp(-t*29)*smooth(t/.0004)
                mix(effects, strike+offset, flash, -21.2-j*.98, .65*math.cos(j*3))
            drum(strike+.32, 39, -23, -.35, True)
            crash(strike, -30, .43)
        else:
            chord('choir', [57, 64, 69, 76], at+.1, 3.23, -32, 8)
            for j, pitch in enumerate((69, 76, 81, 85)):
                toll(strike+j*.132, pitch, -28-j*1.5, -.63+j*.4, 2.18, little=True)


def finale():
    # Full orchestra takes up the game's title cell D–F–A–G# from Score.ts.
    call([(20, 62, .46), (20.5, 65, .46), (21, 69, .64), (21.69, 68, .27),
          (22, 69, .46), (22.5, 65, .46), (23, 64, .46), (23.5, 62, .48)], -23.1, True)
    for start, length, bass, pad in (
        (20, 2, 38, [50, 57, 65]), (22, 1, 34, [46, 53, 62]), (23, 1, 36, [48, 55, 64]),
        (24, 1, 31, [43, 50, 58]), (25, 1, 39, [51, 58, 67]), (26, .72, 33, [45, 52, 61]),
    ):
        play('brass', bass, start, length-.08, -27.8, .21)
        chord('strings', pad, start, length-.036, -31.4, 1.4)
        chord('choir', [pad[1], pad[2]], start, length-.082, -32.4, 2.3)
        play('organ', bass, start, length-.04, -32.7)
        if start < 24:
            for j in range(int(4*length)):
                play('strings', pad[j % 2], start+j*.25, .147, -29 if j % 3 == 0 else -34, .28, True)
    blow(20, -15.4)
    crash(20, -30.8, -.48)
    toll(20.01, 62, -28.2, .39, 3.7)
    for offset, pitch in ((.51, 112), (.77, 102), (1., 66), (1.53, 110), (2., 51),
                          (2.42, 128), (2.50, 78), (3., 63), (3.48, 88), (3.78, 120)):
        drum(20+offset, pitch, -21 if pitch > 85 else -17.6, .38 if pitch > 96 else -.28)

    # Leonis strikes on frame 534, over the full-orchestra reprise.
    gust(20.68, .41, -32, -.73, 3900)
    for j, pitch in enumerate((69, 74, 77, 81)):
        toll(21.44+j*.17, pitch, -34+j, .67-j*.29, 1.32, little=True)
    blow(22.25, -16.8)
    gust(22.25, .52, -24, .81, 4700)
    steel(22.29, -27.4, 881, .23)

    # A short accelerando through the nave: duplets, triplets, sixteenths.
    for start, grid, steps in ((24, .25, [55, 58, 62, 67]), (25, 1/6, [63, 67, 70, 75, 70, 67]),
                               (26, .125, [64, 67, 69, 73, 76, 79])):
        for j, pitch in enumerate(steps):
            when = start+j*grid
            play('strings', pitch, when, grid*.77, -28.2, -.52, True)
            play('strings', pitch-12, when, grid*.81, -27.5, .45, True)
            drum(when, 63 if j % 3 == 0 else (112 if j % 2 else 98), -23+j*.32, (-1)**j*.42)
    # Gate locks and stereo air movement. Leave space for the title transient.
    steel(23.92, -27.5, 189, -.56)
    steel(24.06, -26.9, 287, .69)
    gust(24.17, .78, -25.7, -.88, 1400)
    gust(25.38, 1.53, -26.5, .93, 3500)
    gust(26.65, 1.22, -23.2, -.71, 6900)
    t = clock(2.6)
    mix(effects, 24., band(len(t), 36, 123)*smooth(t/.47)*smooth((2.6-t)/.43), -28.5)

    # Home in D minor. Harmonic motion dies away before the last bell partial.
    blow(27, -14.1)
    crash(27, -31, .34)
    steel(27.02, -25.7, 293.66, -.32)
    toll(27.01, 50, -21.6, .21, 4.89)
    toll(27.07, 62, -28.3, -.52, 4.32)
    chord('brass', [26, 38, 45], 27, 1.51, -27.6)
    chord('organ', [38, 45, 50, 57], 27, 3.25, -33.8)
    chord('choir', [50, 57, 65, 69], 27, 2.67, -32.4)
    chord('strings', [50, 57, 65, 69], 27, 2.85, -30.8)
    call([(27., 69, 1.20), (28.25, 65, .47), (28.75, 64, .44), (29.22, 62, 1.13)], -25.4, True)
    play('strings', 38, 29.22, 1.36, -32.3, .15)
    toll(29.235, 74, -35, -.27, 2.63, True)


def measure(samples):
    pcm = np.asarray(samples, dtype='<f4').tobytes()
    result = subprocess.run(
        ['ffmpeg', '-hide_banner', '-nostats', '-f', 'f32le', '-ar', str(RATE), '-ac', '2',
         '-i', '-', '-af', 'ebur128=peak=true:framelog=verbose', '-f', 'null', '-'],
        input=pcm, stderr=subprocess.PIPE, check=True,
    ).stderr.decode().split('Summary:')[-1]
    return float(result.split('I:')[1].split()[0]), float(result.split('Peak:')[1].split()[0])


def dynamics(samples, milliseconds=10, peak=False):
    size = RATE * milliseconds // 1000
    windows = samples[:len(samples)//size*size].reshape(-1, size, 2)
    values = np.max(np.abs(windows), axis=(1, 2)) if peak else np.sqrt(np.mean(windows**2, axis=(1, 2)))
    return db(values)


def smooth_gain(envelope, size, width=1):
    if width > 1:
        kernel = np.hanning(width)
        envelope = np.convolve(np.pad(envelope, width//2, mode='edge'), kernel/kernel.sum(), mode='valid')
    positions = (np.arange(len(envelope))+.5) * size / len(envelope)
    return amp(np.interp(np.arange(size), positions, envelope))[:, None]


def actors():
    """Only the dry voices duck the score. Preserve their natural pitch and timing."""
    duck = np.zeros((N, 1))
    cast = [(role, cue) for role, cue, *_ in HEROES] + [('mage', 'special')]
    for i, (role, cue) in enumerate(cast):
        path = ROOT / f'public/assets/audio/voices/{role}/{cue}.mp3'
        samples = subprocess.check_output(
            ['ffmpeg', '-v', 'error', '-i', str(path), '-f', 'f32le',
             '-ac', '1', '-ar', str(RATE), '-'])
        clip = np.frombuffer(samples, dtype='<f4')
        f = np.fft.rfftfreq(len(clip), 1/RATE)
        presence = 1 + .21*np.exp(-.5*((f-2350)/1150)**2)
        clip = np.fft.irfft(np.fft.rfft(clip) * presence * smooth(f/106), n=len(clip))
        power = dynamics(np.repeat(clip[:, None], 2, axis=1))
        idx = np.flatnonzero(power > -40)
        start, end = idx[0]/100, (idx[-1]+1)/100
        clip *= smooth_gain(-.38*np.maximum(power+21, 0), len(clip), 11)[:, 0]
        clip /= rms(clip[round(start*RATE):round(end*RATE)])
        placement = 6 + i*3.5 + .40 - start
        mix(dialogue, placement, clip, -17.2)
        t = clock(len(clip)/RATE+.23)
        # Hold the space between two words, then open up for the impact.
        env = smooth((t-start)/.09) * smooth((end+.202-t)/.113)
        left = round((placement-.101)*RATE)
        duck[left:left+len(t), 0] = env
        print(f'{role:12} {placement+start:5.2f}–{placement+end:5.2f}s;  impact {6+i*3.5+2.25:5.2f}s')
    return duck


def hall(sends):
    """Stereo decorrelated stone hall. The high reflections die first."""
    size = 1 << 21
    t = clock(2.83)
    wet = np.zeros_like(sends)
    for side in (0, 1):
        tail = np.zeros_like(t)
        for lo, hi, rt60, weight in [(89, 550, 2.56, .41), (510, 3800, 2.18, .86),
                                     (3500, 11500, 1.27, .51)]:
            tail += weight * band(len(t), lo, hi) * np.exp(-6.91*t/rt60)
        tail *= smooth((t-.026)/.078)
        tail /= np.linalg.norm(tail)
        for j, time in enumerate((.022, .037, .047, .062, .081, .092)):
            tail[round(RATE*(time+rng.uniform(-.005, .005)))] += .39*(-1)**j
        source = .72 * sends[:, side] + .28 * sends[:, 1-side]
        wet[:, side] = np.fft.irfft(np.fft.rfft(source, size) * np.fft.rfft(tail, size))[:N]
    return wet


def mixdown():
    duck = actors()
    t = clock(32)
    # Brief breath between the accelerating gate and the title, including
    # its reverb. Keep the low strings present underneath spoken syllables.
    picture = shape(t, (0, .68), (1.65, 1.), (26.63, 1.), (26.83, .26),
                    (26.94, .26), (27, 1.), (29.29, 1.), (30.12, .81), (31.82, 0))[:, None]
    music[:] *= amp(-4.7*duck)
    rhythm[:] *= amp(-4.1*duck)
    effects[:] *= amp(-3*duck)
    score = music + rhythm + effects
    score += hall(.163*music + .13*rhythm + .117*effects + .056*dialogue)
    score *= picture
    score *= smooth(t[:, None]/.082)
    track = score + dialogue
    print('Window RMS levels, dBFS (music and effects include the room)')
    for a, b in [(0, 3.5), (3.5, 6), (6.4, 7.66), (9.9, 11.32), (13.4, 15.08),
                 (16.9, 18.38), (20, 24), (24, 27), (27, 30), (30, 32)]:
        x = slice(round(a*RATE), round(b*RATE))
        print(f'{a:5.2f}–{b:5.2f}: {db(rms(score[x])):5.1f} bed  {db(rms(dialogue[x])):6.1f} voice')

    # Gently compress the largest ensemble peaks with a stereo-linked,
    # offline look-ahead envelope. Output stays below -1.5 dB true peak.
    power = dynamics(track)
    track *= smooth_gain(-.36*np.maximum(power+16, 0), N, 19)
    loudness, _ = measure(track)
    track *= amp(-15.8-loudness)
    peaks = dynamics(track, milliseconds=4, peak=True)
    attenuation = np.maximum(peaks+2.0, 0)
    for i in range(1, len(peaks)):
        attenuation[i] = max(attenuation[i], attenuation[i-1]*.935)
    hold = np.maximum.reduce([np.roll(attenuation, -j) for j in range(5)])
    track *= smooth_gain(-hold, N, 5)
    loudness, tp = measure(track)
    track *= amp(min(-15.8-loudness, -1.6-tp))
    assert track.shape == (RATE*32, 2) and np.isfinite(track).all()
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    subprocess.run(
        ['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '2',
         '-i', '-', '-flags', '+bitexact', '-fflags', '+bitexact', '-c:a', 'pcm_s24le', str(OUTPUT)],
        input=np.asarray(track, dtype='<f4').tobytes(), check=True)
    lufs, dbtp = measure(track)
    print(f'{OUTPUT}: 32.000s stereo {lufs:.1f} LUFS, {dbtp:.1f} dBTP, L/R correlation {np.corrcoef(track.T)[0,1]:.3f}')


if __name__ == '__main__':
    eclipse()
    procession()
    finale()
    mixdown()
