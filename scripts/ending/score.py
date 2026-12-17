#!/usr/bin/env python3
"""Five epilogues for Citadel of the Blood Eclipse.

Run python3 scripts/ending/score.py [paladin mercenary witchhunter cleric mage].
Requires NumPy and ffmpeg. The cleric mix uses art/prayer.wav.
Everything else is played or synthesized here. Cue positions are in seconds.
"""
import argparse
import importlib.util
from pathlib import Path
import subprocess
import sys

import numpy as np

HERE = Path(__file__).resolve().parent
OUTPUT = HERE.parents[1] / '.cache/ending'
PRAYER = HERE / 'art/prayer.wav'

# Share the opening film's instruments and stone hall without running its
# arrangement. Use a fresh performance seed and four buses for each film.
spec = importlib.util.spec_from_file_location('overture', HERE.parent / 'opening/score.py')
o = importlib.util.module_from_spec(spec)
sys.dont_write_bytecode = True
spec.loader.exec_module(o)
RATE, TAU = o.RATE, o.TAU
o.N = 24 * RATE
clock, smooth, amp, band = o.clock, o.smooth, o.amp, o.band


def note(key):
    return 12 * (1 + int(key[-1])) + 'C D EF G A B'.index(key[0]) + key.count('#') - key.count('b')


def notes(keys):
    return [note(k) for k in keys.split()]


def pluck(at, pitch, length, level, pan, style='harp'):
    """An unfretted harp, paired lute courses, or the steel bars of a celesta."""
    t = clock(length)
    f = o.hz(pitch)
    if style == 'glass':
        modes = [(1, 1, .75), (2.004, .12, .42), (3.97, .25, .22), (9.26, .075, .095)]
        wave = sum(a*np.cos(TAU*f*r*t)*np.exp(-t/decay) for r, a, decay in modes if r*f < 17600)
        wave += .23*band(len(t), 950, 7200)*np.exp(-112*t)
        o.mix(o.music, at, wave*smooth(t/.002)*smooth((t[-1]-t)/.18), level+1.5, pan)
        return
    lute = style == 'lute'
    for side in ((-1, 1) if lute else (0,)):
        position = o.rng.uniform(.167, .261) if lute else o.rng.uniform(.27, .37)
        wave = np.zeros_like(t)
        # Plucking point selects the nodes. Upper partials lose energy much
        # faster than the fundamental, especially on the short lute courses.
        for k in range(1, min(int(16000/f), 20)):
            ratio = k * np.sqrt(1 + k*k*(.000019 if lute else .000042))
            tone = f * ratio * (1 + side*.0014)
            strength = np.sin(np.pi*k*position) / k**(1.08 if lute else 1.51)
            body = 1 + .28*np.exp(-((tone-237)/60)**2) + .24*np.exp(-((tone-532)/95)**2)
            phase = TAU*tone*t + k*.063*(1-np.exp(-75*t))
            wave += body*strength*np.sin(phase)*np.exp(-t*((2.8 if lute else 1.32)+k**1.34*.32))
        wave += band(len(t), 714, 4860) * (.14 if lute else .055) * np.exp(-68*t)
        wave *= smooth(t/.0024)*smooth((t[-1]-t)/min(.14, length*.2))
        o.mix(o.music, at+side*.003, wave, level+(1.3 if lute else 3.), pan+side*.1)


def whistle(at, pitch, length, level, pan):
    """Small wooden whistle, with an airy chiff and late vibrato."""
    t = clock(length+.078)
    bend = o.rng.uniform(-41, -16)*np.exp(-t/.025)
    bend += 11*smooth(t/.19)*np.sin(TAU*t*o.rng.uniform(4.8, 5.6))
    bend -= 9*smooth((t-length)/.057)
    phase = TAU * o.hz(pitch)/RATE * np.cumsum(np.exp2(bend/1200))
    breath = smooth(t/.037)*smooth((t[-1]-t)/.088)
    tone = np.sin(phase) + .28*np.sin(phase*2+.3) + .115*np.sin(phase*3.004)
    tone += .054*np.sin(4*phase+.8) + .027*np.sin(6*phase)
    air = band(len(t), 1560, 6220)*(.038 + .38*np.exp(-t/.032))
    o.mix(o.music, at-.019, (tone*breath+air*smooth(t/.008)*smooth((t[-1]-t)/.06)), level+2.5, pan)


def phrase(part, at, beat, tune, level, pan=0):
    """A sequence of (pitch, beats) pairs. A dash is a rest."""
    for key, beats in tune:
        span = beats*beat
        if key != '-':
            n = note(key)
            vol = level + o.rng.uniform(-.45, .45)
            if part in ('glass', 'lute', 'harp'):
                pluck(at, n, span+.98, vol, pan, part)
            elif part == 'whistle':
                whistle(at, n, span*.96, vol, pan)
            else:
                o.play(part, n, at, span*.94, vol, pan, swell=2.5 if span > .76 else 0)
        at += span


def sustain(part, score, level, swell=2.8):
    for start, length, chord in score:
        o.chord(part, notes(chord), start, length-.065, level, swell=swell)


def picking(style, at, length, chord, pattern, level, pan):
    pitches = notes(chord)
    step = length/len(pattern)
    for i, key in enumerate(pattern):
        if key == '-':
            continue
        offset = i*step + o.rng.uniform(-.008, .008)
        weight = (1.7 if i == 0 else 0) + o.rng.uniform(-.88, .88)
        pluck(at+offset, pitches[int(key)], min(length+.18-offset, 1.32),
              level+weight, pan, style)


def air(at, length, level, lo, hi):
    t = clock(length)
    for side in (-1, 1):
        breath = .74 + .19*np.sin(t*2.63+side) + .07*np.sin(t*5.67)
        env = breath*smooth(t/.79)*smooth((t[-1]-t)/1.35)
        o.mix(o.effects, at, band(len(t), lo, hi, -.51)*env, level-3, .89*side)


def step(at, level, pan, hoof=False):
    t = clock(.234)
    resonance = o.rng.uniform(145, 188) if hoof else o.rng.uniform(74, 92)
    tone = np.sin(TAU*resonance*t + 4*(1-np.exp(-t*92)))
    grit = band(len(t), 191, 905)*np.exp(-t*39)
    grit += .33*band(len(t), 1250, 6800)*np.exp(-t*(58 if hoof else 24))
    wave = (.72*tone*np.exp(-t*21)+grit)*smooth(t/.002)*smooth((t[-1]-t)/.035)
    o.mix(o.effects, at, wave, level, pan)


def birds(at, pan, level):
    for start, pitch, length in [(0, 2450, .17), (.22, 3120, .14), (.46, 2715, .21)]:
        t = clock(length)
        u = t/length
        hz = pitch * (.79+.25*np.sin(4.26*u)+.014*np.sin(t*329))
        wave = np.sin(TAU/RATE*np.cumsum(hz))*np.sin(np.pi*u)**2
        o.mix(o.effects, at+start, wave, level, pan)


def dawn(key, bloom, sky):
    # In each film the dark first bell breaks into drifting upper harmonics.
    o.drum(.085, 44, -23, boom=True)
    o.toll(.15, note(key), -29, -.32, 3.77)
    o.gust(1.13, .93, -29.7, -.76, 3200)
    o.sparks(.68, 1.12, 46, -34)
    # The first fragment flashes at 1.07 s. The upper partials fan out
    # toward the two sides as the daylight overtakes the frame at 1.385.
    shards = np.random.default_rng(8041)
    t = clock(1.25)
    for j in range(28):
        freq = o.hz(note(key)) * shards.choice([5, 8, 9, 12, 16, 20, 24, 27])
        freq *= shards.uniform(.991, 1.009)
        offset = .77*(j/28)**2
        pan = (-1)**j*(.23+.67*j/28)
        sparkle = np.sin(TAU*freq*t) + .3*np.cos(TAU*1.647*freq*t)
        sparkle *= np.exp(-t*shards.uniform(5, 11))*smooth(t/.001)*smooth((t[-1]-t)/.08)
        o.mix(o.effects, 1.07+offset, sparkle, -36-.3*j, pan)
    pulse = np.sin(TAU*47*t + 6.5*(1-np.exp(-53*t)))
    o.mix(o.effects, 1.065, pulse*smooth(t/.01)*np.exp(-t*4.88), -23)
    shine = np.sin(TAU*o.hz(note(key))*4*t) + .31*np.sin(TAU*o.hz(note(key))*6*t)
    o.mix(o.effects, 1.08, shine*smooth(t/.3)*smooth((t[-1]-t)/.95), -35)
    air(0, 5.48, -38, 74, 490)
    sustain('strings', [(0, 2.25, bloom), (2.25, 1.75, sky)], -34.8, 6)
    o.gust(3.88, 1.82, -34, .8, 3560)
    for i, n in enumerate(notes(sky)):
        pluck(2.29+i*.193, n+12, 1.9, -33-i, -.46+i*.23, 'glass')


def paladin():
    # Varen. A two-bar hymn in D. The F of the eclipse rises to F-sharp.
    dawn('D3', 'D3 A3 F4', 'D3 A3 E4 F#4')
    phrase('horn', .47, .5, [('A3', 1), ('D4', 2), ('E4', 1), ('F#4', 3)], -30, -.19)
    sustain('organ', [(1, 3, 'D2 A2'), (4, 3, 'D2 A2 D3'), (7, 1.5, 'G2 D3'),
                      (8.5, 1.5, 'A2 E3'), (10, 3, 'B2 F#3'), (13, 1.5, 'E2 B2'),
                      (14.5, 1.5, 'A2 E3'), (21, 1.72, 'D2 A2 D3')], -34.5)
    choir = [(4, 1.5, 'D3 A3 F#4'), (5.5, 1.5, 'A3 D4 F#4'),
             (7, 1.5, 'G3 B3 D4'), (8.5, 1.5, 'A3 C#4 E4'),
             (16, 1.25, 'D3 A3 F#4'), (17.25, 1.25, 'G3 B3 D4'),
             (18.5, 1.25, 'E3 B3 G4'), (19.75, 1.25, 'A3 C#4 E4'), (21, 1.82, 'D3 A3 F#4')]
    sustain('choir', choir, -32.6, 4.4)
    sustain('strings', [(4, 3, 'D3 A3 D5'), (7, 1.5, 'G2 B3 D5'),
                        (8.5, 1.5, 'A2 E3 C#5'), (10, 1.5, 'B2 F#3 D4'),
                        (11.5, 1.5, 'G2 B3 D4'), (13, 1.5, 'E3 G3 B3'),
                        (14.5, 1.5, 'A2 E3 C#4'), (16, 1.25, 'D2 A3 D4'),
                        (17.25, 1.25, 'G2 B3 D4'), (18.5, 1.25, 'E2 G3 B3'),
                        (19.75, 1.25, 'A2 E3 G3'), (21, 1.58, 'D3 A3 F#4')], -32.7)
    phrase('horn', 4, .75, [('D4', 1.5), ('F#4', .5), ('E4', 1), ('D4', 1),
                            ('B3', .5), ('D4', .5), ('G4', 1), ('F#4', .5), ('E4', 1.5)], -25.7, -.2)
    # The salute passes the theme to the violins, leaving the horn silent.
    phrase('strings', 10, .75, [('B4', 1.5), ('A4', .5), ('G4', 1), ('F#4', .5), ('E4', .5),
                                ('G4', 1), ('B4', 1), ('A4', .5), ('E4', .5), ('C#4', 1)], -26.7, -.36)
    o.steel(5.18, -31, 733.9, -.14)
    step(5.29, -34, -.18)
    o.toll(5.3, 81, -37, -.15, 2.1, little=True)
    air(9.55, 6.1, -42, 125, 1700)
    o.gust(11.49, .51, -35, -.57, 3920)
    o.steel(11.49, -34, 554, .22)
    # The riding rhythm grows out of a triplet. The horse recedes to the right.
    line = [('D4', 1), ('A4', 1), ('G4', .5), ('F#4', .5), ('D4', 1),
            ('B3', .5), ('E4', .5), ('G4', 1), ('F#4', .5), ('E4', 1.5), ('D4', 2.28)]
    phrase('horn', 16, .625, line, -25.3, -.12)
    phrase('strings', 16, .625, [(n[:-1]+str(int(n[-1])+1), count) for n, count in line], -30.6, -.4)
    for j in range(8):
        for offset, level in ((0, -30), (.103, -32), (.271, -33)):
            step(16.01+.625*j+offset+o.rng.normal(0, .005), level-j*.92, -.51+.156*j, True)
    o.drum(16.01, 73, -23, boom=True)
    air(15.7, 7.7, -37, 114, 2290)
    birds(19.58, .74, -46)
    o.toll(21.01, note('D4'), -29, .19, 2.85)


def mercenary():
    # Karg. A small whistle and the doubled courses of a lute in lilting 6/8.
    dawn('E3', 'E3 B3 G4', 'E3 B3 F#4 G4')
    phrase('lute', .65, .48, [('E3', 1), ('B3', 1), ('E4', 1.5), ('G4', .5),
                               ('F#4', 1), ('B3', 1), ('D4', 1)], -27, .12)
    changes = [(4, 'E3 B3 G4 B4'), (5.5, 'D3 G3 B3 D4'), (7, 'C3 G3 E4 G4'),
               (8.5, 'B2 G3 D4 G4'), (10, 'A2 E3 C4 E4'), (11.5, 'E3 B3 G4 B4'),
               (13, 'C3 G3 E4 G4'), (14.5, 'D3 A3 C4 F#4'), (16, 'G2 D3 B3 D4'),
               (17.25, 'E3 B3 G4 B4'), (18.5, 'C3 G3 E4 G4'), (19.75, 'D3 A3 C4 F#4')]
    for index, (at, harmony) in enumerate(changes):
        span = 1.5 if at < 16 else 1.25
        picking('lute', at, span, harmony, '012132' if index % 2 == 0 else '021312', -27.6, .29)
        bass, fifth, top, high = notes(harmony)
        o.play('strings', bass-12 if bass >= 47 else bass, at, span-.15, -32.1, .22)
        o.play('strings', top, at, span-.078, -36.3, -.49, swell=3)
        if at < 10:
            o.play('choir', high, at, span-.05, -34.2, -.32, swell=4.8)
        elif at >= 16:
            o.play('strings', fifth, at, span-.066, -32.4, .29)
            o.drum(at, 94, -26.7, -.2)
            o.drum(at+span*.5, 127, -30.5, .17)
    phrase('whistle', 4, .25, [('B4', 3), ('G4', 2), ('A4', 1), ('B4', 3), ('D5', 3),
                               ('E5', 3), ('D5', 1), ('C5', 2), ('B4', 4), ('G4', 2)], -26.4, -.22)
    # The melody drops into the cello register underneath the tags.
    phrase('strings', 10, .25, [('C4', 5), ('B3', 1), ('G3', 4), ('B3', 2),
                               ('E4', 4), ('D4', 2), ('A3', 3), ('F#3', 2), ('-', 1)], -27.3, -.12)
    phrase('whistle', 16, 1.25/6, [('D5', 3), ('B4', 2), ('A4', 1), ('B4', 3), ('G4', 2), ('A4', 1),
                                  ('C5', 3), ('E5', 2), ('D5', 1), ('A4', 2), ('F#4', 1),
                                  ('A4', 2), ('B4', 1), ('G4', 6)], -25.1, -.24)
    picking('lute', 21, 1.7, 'G2 D3 G3 B3 D4 G4', '012345--', -29, .26)
    sustain('strings', [(21, 1.67, 'G2 B3 D4')], -34.2)
    air(4, 5.3, -40, 125, 1050)
    for j in range(5):
        pluck(5.24+j*.54, (76, 79, 81, 79, 76)[j], 1.76, -40, .5-j*.22, 'glass')
    o.gust(10.32, .38, -34, -.55, 1040)
    step(10.34, -24.7, -.29)
    o.drum(10.34, 63, -27.8, -.22)
    o.sparks(10.36, .12, 6, -38)
    for offset, hz in ((0, 1044), (.052, 1472), (.15, 1990), (.57, 1044), (.64, 1732)):
        o.steel(12.14+offset, -34.8, hz, .08)
    air(15.3, 7.3, -36, 156, 2145)
    for j in range(8):
        step(16.25+.625*j, -33-j*.77, j*.10-.36)
    birds(17.8, -.62, -44)
    birds(20.18, .57, -42)


def witchhunter():
    # Sylvia. A mirrored figure in three, three and two, over a steady pulse.
    dawn('B3', 'B2 F#3 D4', 'B2 F#3 C#4 E4')
    phrase('glass', .42, .5, [('B4', 1), ('F#5', 2), ('C#5', 1), ('D5', 1), ('A4', 2)], -30.2, -.27)
    air(3.4, 12, -41.6, 240, 3100)
    harmony = [(4, 2, 'B3 F#4 C#5 D5'), (6, 2, 'G#3 E4 B4 D5'), (8, 2, 'G3 D4 B4 F#5'),
               (10, 2, 'E3 B3 G4 B4'), (12, 2, 'D3 A3 F#4 C#5'), (14, 1, 'G3 D4 A4 B4'),
               (15, 1, 'F#3 C#4 E4 A#4'), (16, 1.5, 'D3 A3 F#4 A4'), (17.5, 1.5, 'G3 B3 D4 G4'),
               (19, 1, 'E3 B3 F#4 G4'), (20, 1, 'A3 C#4 E4 G4')]
    for at, span, pitches in harmony:
        low, fifth, top, _ = notes(pitches)
        o.play('strings', low-12, at, span-.05, -31.6, .32, swell=2)
        o.play('strings', top, at, span-.05, -33.8, -.37, swell=3.8)
        o.play('strings', fifth, at, span-.05, -35.4, .12)
        code = '01231023' if at < 10 else '3021-210' if at < 14 else '0123'
        if 16 <= at < 19:
            code = '012321032123'
        picking('harp', at, span, pitches, code, -31.6, .37)
        if at < 10:
            for j in (0, 3, 6):
                o.play('strings', low, at+j*.25, .105, -30, -.24, short=True)
        elif at < 16:
            o.play('choir', top, at, span-.06, -34.4, .34, swell=5)
    motif = [('B4', 2), ('D5', 1), ('C#5', 2), ('A4', 1), ('F#4', 2),
             ('G#4', 2), ('B4', 1), ('D5', 2), ('C#5', 1), ('B4', 2),
             ('G4', 3), ('B4', 1), ('D5', 2), ('F#5', 2)]
    phrase('glass', 4, .25, motif, -26.4, -.41)
    phrase('strings', 4.01, .25, motif, -32.6, .23)
    # The reflected cultist hears the contour turn back on itself.
    phrase('strings', 10, .5, [('E5', 1.5), ('B4', .5), ('G4', 2), ('F#4', 1.5),
                                ('A4', .5), ('C#5', 1), ('D5', 1), ('B4', 1.5),
                                ('A4', .5), ('A#4', 1.7)], -27.4, -.28)
    phrase('glass', 10.34, .25, [('B5', 3), ('G5', 2), ('E5', 3), ('A5', 3),
                                  ('F#5', 2), ('C#5', 3), ('D5', 3), ('A#4', 2)], -34.2, .49)
    # Wide shot. A quick rising run clears the battlements, then the high
    # strings hold the horizon. Leave a ninth hanging over the closing B.
    for j, pitch in enumerate(notes('F#4 A#4 C#5 E5 F#5 A#5 C#6')):
        pluck(15.28+.094*j, pitch, .69, -31.8, .39-.11*j)
    leap = [('F#4', 1), ('A4', 1), ('D5', 1), ('G5', 1.5), ('F#5', .5), ('D5', 1),
            ('B4', 1), ('G4', .5), ('B4', .5), ('A4', .5), ('E5', .5), ('C#5', 1)]
    phrase('strings', 16, .5, leap, -25, -.32)
    phrase('whistle', 16, .5, leap, -32.8, .36)
    sustain('strings', [(21, 1.7, 'B2 F#3 D4 B4')], -31.3)
    phrase('glass', 21, .226, [('B4', 2), ('D5', 1), ('C#5', 3)], -28.5, -.27)
    o.drum(16, 80, -25, -.15)
    # A wax seal breaks, then a sharp, tinkling shower across the field.
    step(5.12, -32, .26)
    o.sparks(5.14, .34, 21, -32)
    for j, freq in enumerate((1370, 1890, 1030, 1620)):
        o.steel(5.17+.05*j, -36.8-j, freq, .52-j*.24)
    o.gust(10.04, .84, -35, .82, 5100)
    o.gust(16.06, .73, -28, -.89, 6150)
    o.gust(17.68, 2.11, -33, .92, 2640)
    air(15.41, 7.87, -35.4, 127, 1800)
    birds(19.12, -.51, -45)


def cleric():
    # Azrael. Three independent lines answer the prayer in a slow six.
    dawn('F3', 'D3 A3 F4', 'F3 C4 A4')
    phrase('choir', 1, 1, [('D4', 1), ('E4', 1), ('F4', 1)], -32.5, -.39)
    sustain('organ', [(3.12, 2.89, 'F2 C3 F3'), (6, 2, 'D3 A3'), (8, 2, 'Bb2 F3'),
                      (10, 2, 'F2 C3'), (12, 2, 'G2 D3'), (14, 2, 'C3 G3'),
                      (16, 2.5, 'F2 C3 F3'), (18.5, 1.25, 'Bb2 F3'), (19.75, 1.25, 'C3 G3'),
                      (21, 1.74, 'F2 C3 F3')], -34.2)
    sustain('strings', [(4, 2, 'F3 A3 C4'), (6, 2, 'D3 A3 F4'), (8, 2, 'Bb2 F3 D4'),
                        (10, 2, 'F3 C4 A4'), (12, 2, 'G3 Bb3 D4'), (14, 1, 'C3 G3 F4'),
                        (15, 1, 'C3 G3 E4'), (16, 2.5, 'F3 A3 C4'),
                        (18.5, 1.25, 'Bb2 F3 D4'), (19.75, 1.25, 'C3 E3 G4'),
                        (21, 1.66, 'F3 A3 C4')], -34.1, 4)
    phrase('harp', 4, .5, [('C4', 1), ('F4', 1), ('A4', 1), ('C5', 1),
                            ('D5', 3), ('A4', 1), ('F4', 2), ('D4', 1), ('F4', 1)], -29.7, .25)
    # Keep the middle of the chapel quiet from six to nine seconds for the spoken line.
    air(3.7, 7.57, -43, 120, 1200)
    o.steel(4.79, -39.2, 879, .18)
    o.steel(4.93, -40.4, 1317, .06)
    tenor = [('C4', 1), ('A3', 1), ('Bb3', 1.5), ('D4', .5), ('G3', 1), ('C4', 1)]
    alto = [('F4', 1.5), ('E4', .5), ('D4', 1), ('F4', 2), ('E4', 1)]
    soprano = [('A4', 1.5), ('C5', .5), ('D5', 1), ('Bb4', 1), ('G4', 1), ('C5', 1)]
    phrase('choir', 10, 1., tenor, -32.4, .41)
    phrase('choir', 10, 1., alto, -31.7, -.45)
    phrase('choir', 10, 1., soprano, -29.6, -.16)
    phrase('strings', 10.058, 1., soprano, -32.6, .25)
    for j, pitch in enumerate(notes('C4 F4 A4 C5 D5 F5 A5 C6 D6')):
        pluck(9.74+.202*j, pitch, 1.94, -33-j*.43, -.63+j*.14)
    for j, pitch in enumerate(notes('D5 F5 G5 Bb5 D6 E6 G6')):
        pluck(12.20+.43*j, pitch, 1.84, -36.1, .57-j*.17, 'glass')
    phrase('choir', 16, .625, [('A4', 2), ('C5', 1), ('A4', 1), ('F4', 1), ('D4', 1),
                               ('E4', 1), ('G4', 1), ('F4', 2.67)], -29.8, .09)
    phrase('strings', 16, .625, [('C5', 1.5), ('A4', .5), ('F4', 2), ('D4', 2),
                                 ('C4', 2), ('A3', 2.67)], -31.4, -.41)
    # The distant abbey bells carry across the valley.
    for at, key, level, pan in ((16.11, 'F3', -29, .2), (17.62, 'C4', -31, -.4),
                                (19.98, 'C4', -32, .31), (21, 'F4', -31, -.23)):
        o.toll(at, note(key), level, pan, min(3.51, 23.91-at))
    for j in range(7):
        step(16.48+j*.68, -40-j*.65, -.23)
    air(15.67, 7.46, -39.5, 164, 1252)
    birds(18.59, -.76, -46)


def mage():
    # Four glass notes leave one beat open. A fifth note answers as the
    # missing star returns, then the horn takes the melody at sunrise.
    dawn('A2', 'A2 E3 C4', 'A2 E3 B3 C4')
    motif = [('A4', 1), ('E5', 1), ('D5', 1), ('B4', 1)]
    phrase('glass', 4.35, .56, motif, -27, .14)
    phrase('glass', 10.35, .56, motif + [('C5', 2)], -26.3, .14)
    chords = [(4, 3, 'A2 E3 C4 E4'), (7, 3, 'F2 C3 A3 E4'),
              (10, 3, 'D3 A3 F4 C5'), (13, 3, 'G2 D3 B3 D4'),
              (16, 2.5, 'C3 G3 E4 G4'), (18.5, 1.25, 'F2 C3 A3 E4'),
              (19.75, 1.25, 'G2 D3 B3 D4'), (21, 1.8, 'C3 G3 E4 C5')]
    sustain('strings', chords, -33.4, 3.2)
    sustain('choir', chords[3:], -36, 4)
    for at, length, harmony in chords:
        picking('harp', at, length, harmony, '0123-21-' if length > 2 else '0123', -29.3, -.21)
    phrase('horn', 16, .625, [('C4', 1), ('G4', 1), ('F4', 1), ('D4', 1),
                             ('E4', 1.5), ('D4', .5), ('B3', 2), ('C4', 2.2)], -26.4, -.12)
    air(3.88, 11.9, -39, 102, 1360)
    o.sparks(6.6, 1.1, 15, -41)
    o.toll(12.6, note('C5'), -33, .3, 2.8, little=True)
    o.gust(15.8, 1.25, -30, -.4, 2800)
    birds(17.9, .48, -43)
    o.toll(21, note('C4'), -30, -.1, 2.8)


def prayer():
    """Place the original voice at 6.00 s, without a pitch or tempo change."""
    raw = subprocess.check_output(['ffmpeg', '-v', 'error', '-i', str(PRAYER),
                                   '-ar', str(RATE), '-ac', '1', '-f', 'f32le', '-'])
    clip = np.frombuffer(raw, dtype='<f4')
    # Use a 10 ms activity envelope to place the first syllable, leaving
    # the natural breaths intact. Keep all voiced material between the cuts.
    power = o.dynamics(np.repeat(clip[:, None], 2, axis=1))
    active = np.flatnonzero(power > max(power.max()-35, -67))
    if not len(active):
        raise ValueError('No speech detected in prayer.wav')
    onset, end = active[0]/100, (active[-1]+1)/100
    f = np.fft.rfftfreq(len(clip), 1/RATE)
    presence = smooth(f/108)*(1+.17*np.exp(-.5*((f-2380)/1050)**2))
    clip = np.fft.irfft(np.fft.rfft(clip)*presence, n=len(clip))
    clip *= o.smooth_gain(-.34*np.maximum(power-power.max()+11, 0), len(clip), 11)[:, 0]
    clip = clip/o.rms(clip[round(onset*RATE):round(end*RATE)])
    o.mix(o.dialogue, 6-onset, clip, -19.3)
    last = 6+end-onset
    t = clock(24)
    depth = smooth((t-5.74)/.22)*smooth((last+.33-t)/.34)
    o.music[:] *= amp(-5.2*depth[:, None])
    print(f'  Prayer {6:.2f}–{last:.2f} s')
    return slice(6*RATE, round(last*RATE))


def master(hero):
    spoken = prayer() if hero == 'cleric' else None
    sends = {'paladin': .166, 'mercenary': .124, 'witchhunter': .154, 'cleric': .184, 'mage': .179}
    t = clock(24)
    room = o.hall(sends[hero]*o.music + .115*o.rhythm + .132*o.effects + .066*o.dialogue)
    bed = o.music + o.rhythm + o.effects + room
    if spoken:
        margin = o.db(o.rms(o.dialogue[spoken])/o.rms(bed[spoken]))
        print(f'  Prayer is {margin:.1f} dB above the backing track')
    # A little space before the title. The hall trails off to complete silence.
    mix = (bed + o.dialogue)*smooth(t/.16)[:, None]*smooth((23.86-t)/1.73)[:, None]
    power = o.dynamics(mix)
    mix *= o.smooth_gain(-.32*np.maximum(power+18, 0), o.N, 25)
    level, _ = o.measure(mix)
    mix *= amp(-16.8-level)
    # Stereo-linked lookahead. Keep transient detail in the bells.
    attenuation = np.maximum(o.dynamics(mix, milliseconds=4, peak=True)+2.6, 0)
    for i in range(1, len(attenuation)):
        attenuation[i] = max(attenuation[i], .945*attenuation[i-1])
    hold = np.maximum.reduce([np.roll(attenuation, -i) for i in range(5)])
    mix *= o.smooth_gain(-hold, o.N, 5)
    level, peak = o.measure(mix)
    mix *= amp(min(-16.8-level, -1.9-peak))
    assert mix.shape == (24*RATE, 2) and np.isfinite(mix).all()
    assert np.max(np.abs(mix[-RATE//10:])) == 0
    OUTPUT.mkdir(exist_ok=True, parents=True)
    dest = OUTPUT/(hero+'.wav')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(RATE), '-ac', '2',
                    '-i', '-', '-flags', '+bitexact', '-fflags', '+bitexact',
                    '-c:a', 'pcm_s24le', str(dest)],
                   input=np.asarray(mix, dtype='<f4').tobytes(), check=True)
    level, peak = o.measure(mix)
    correlation = np.corrcoef(mix.T)[0,1]
    print(f'  {dest.name}    {level:.1f} LUFS    {peak:.1f} dBTP    L/R correlation {correlation:.3f}')


ARRANGEMENTS = {'paladin': paladin, 'mercenary': mercenary, 'witchhunter': witchhunter, 'cleric': cleric, 'mage': mage}

if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('heroes', nargs='*', metavar='hero', help=', '.join(ARRANGEMENTS))
    args = parser.parse_args()
    for hero in args.heroes or ARRANGEMENTS:
        if hero not in ARRANGEMENTS:
            parser.error('Unknown hero ' + hero)
        print('Rendering ' + hero, flush=True)
        o.rng = np.random.default_rng(228236 + list(ARRANGEMENTS).index(hero))
        o.music, o.rhythm, o.effects, o.dialogue = [np.zeros((o.N, 2)) for _ in range(4)]
        ARRANGEMENTS[hero]()
        master(hero)
