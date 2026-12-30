#!/usr/bin/env python3
"""Composes the music and makes the sound effects of the Studio's concept films (config/film/sound), from nothing but arithmetic.

Usage: python3 compose.py <out-dir> [name ...]

Writes music_<calm|confident|dramatic|original|uplifting>.wav (44.1 kHz stereo) and the ten effects the film engine asks for (mono), or only
those named. The Studio keeps the music as Opus: ffmpeg -i music_calm.wav -c:a libopus -b:a 128k music_calm.opus. The same script always
writes the same sound. Needs numpy.

Each track is some seventy seconds long: an opening, a body that repeats every four bars so that audio.py can lengthen it without a seam,
and an ending of its own. To use other music, put files of the same names in config/film/sound.
"""
import os
import sys
import wave

import numpy as np

SR = 44100
TAU = 2 * np.pi
rng = np.random.default_rng(20261230)


def hz(note):
    return 440.0 * 2 ** ((note - 69) / 12)


def clock(seconds):
    return np.arange(int(seconds * SR)) / SR


def filtered(x, low=None, high=None):
    """x without what lies below `low` or above `high` (Hz), each edge rolling off over about an octave."""
    f = np.fft.rfftfreq(len(x), 1 / SR)
    g = np.ones(len(f))
    if low:
        g *= 1 / (1 + (low / np.maximum(f, 1e-3)) ** 6)
    if high:
        g *= 1 / (1 + (f / high) ** 6)
    return np.fft.irfft(np.fft.rfft(x) * g, len(x))


def noise(seconds, low=None, high=None):
    return filtered(rng.standard_normal(int(seconds * SR)), low, high)


def swell(t, seconds, attack, release):
    return np.clip(t / attack, 0, 1) ** 1.5 * np.clip((seconds - t) / release, 0, 1) ** 1.5


# ---------------------------------------------------------------- instruments

def pad(note, seconds, bright=1.0):
    """A soft, slowly moving string-like tone: three voices a little out of tune with each other."""
    t = clock(seconds + 1.4)
    y = np.zeros(len(t))
    for cents in (-7, 0, 6):
        f = hz(note) * 2 ** (cents / 1200)
        drift = 0.0012 * np.sin(TAU * rng.uniform(0.15, 0.4) * t + rng.uniform(0, TAU))
        phase = TAU * f * (t + np.cumsum(drift) / SR) + rng.uniform(0, TAU)
        for k in range(1, 9):
            if k * f < 9000:
                y += np.sin(k * phase) / k ** (2.3 - 0.5 * bright)
    return y * swell(t, seconds + 1.4, min(1.1, seconds * 0.35), 1.6) / 4


def strings(note, seconds, bite=1.0):
    """A bowed note, for driving patterns."""
    t = clock(seconds + 0.12)
    f = hz(note)
    phase = TAU * f * t + 0.012 * np.sin(TAU * 5.2 * t) * np.clip(t / 0.3, 0, 1) * 6
    y = sum(np.sin(k * phase + k) / k ** 1.35 * np.exp(-0.16 * k / bite) for k in range(1, 14) if k * f < 11000)
    return y * np.clip(t / 0.025, 0, 1) * np.exp(-t * 1.6 / max(seconds, 0.1)) * np.clip((seconds + 0.12 - t) / 0.1, 0, 1) / 2


def piano(note, seconds, touch=0.7):
    """An electric piano: a bell-like start over a round body."""
    t = clock(seconds + 0.9)
    f = hz(note)
    index = (0.5 + 1.7 * touch) * np.exp(-t * 5.5) + 0.22
    body = np.sin(TAU * f * t + index * np.sin(TAU * f * t))
    bell = 0.16 * touch * np.sin(TAU * 7.01 * f * t) * np.exp(-t * 16) if 7 * f < 15000 else 0
    return (body * np.exp(-t * (1.1 + f / 900)) + bell) * np.clip(t / 0.004, 0, 1) * np.clip((seconds + 0.9 - t) / 0.35, 0, 1) * 0.75


def mallet(note, seconds=0.9):
    """A wooden bar struck with a soft mallet."""
    t = clock(seconds)
    f = hz(note)
    y = np.sin(TAU * f * t) * np.exp(-t * (4.2 + f / 260)) + 0.3 * np.sin(TAU * 3.93 * f * t) * np.exp(-t * 19)
    y += 0.09 * np.sin(TAU * 9.2 * f * t) * np.exp(-t * 48) if 9.2 * f < 16000 else 0
    return y * np.clip(t / 0.0025, 0, 1) * np.clip((seconds - t) / 0.08, 0, 1)


def pluck(note, seconds=0.5, bright=1.0):
    """A muted string."""
    t = clock(seconds)
    f = hz(note)
    y = sum(np.sin(TAU * k * f * t + 0.6 * k) / k * np.exp(-t * (7 + 3.6 * k / bright)) for k in range(1, 11) if k * f < 12000)
    return y * np.clip(t / 0.003, 0, 1) * np.clip((seconds - t) / 0.05, 0, 1) * 0.7


def bass(note, seconds):
    t = clock(seconds + 0.06)
    f = hz(note)
    y = np.sin(TAU * f * t) + 0.42 * np.sin(TAU * 2 * f * t + 0.4) * np.exp(-t * 3) + 0.16 * np.sin(TAU * 3 * f * t) * np.exp(-t * 6)
    return np.tanh(1.3 * y) * np.clip(t / 0.008, 0, 1) * np.exp(-t * 0.9) * np.clip((seconds + 0.06 - t) / 0.06, 0, 1) * 0.8


def kick(depth=1.0):
    t = clock(0.34)
    f = 46 + 78 * np.exp(-t * 34)
    return (np.sin(TAU * np.cumsum(f) / SR) * np.exp(-t * 11 / depth) + 0.05 * noise(0.34, 1500, 6000) * np.exp(-t * 220)) * np.clip(t / 0.0015, 0, 1)


def tom(note):
    t = clock(0.9)
    f = hz(note) * (1 + 0.5 * np.exp(-t * 22))
    return (np.sin(TAU * np.cumsum(f) / SR) * np.exp(-t * 5.5) + 0.05 * noise(0.9, 200, 1600) * np.exp(-t * 30)) * np.clip(t / 0.002, 0, 1)


def shaker(length=0.07):
    t = clock(length + 0.05)
    return noise(length + 0.05, 5200, 13000) * np.clip(t / 0.012, 0, 1) * np.exp(-t * 5 / length) * 0.42


def clap():
    t = clock(0.26)
    hits = sum(np.where(t >= d, np.exp(-(t - d) * r), 0) for d, r in ((0, 260), (0.011, 260), (0.022, 34)))
    return noise(0.26, 900, 5200) * hits * 0.42


def snap():
    t = clock(0.16)
    return (noise(0.16, 1500, 4200) * np.exp(-t * 60) * 0.5 + np.sin(TAU * 1720 * t) * np.exp(-t * 85) * 0.3) * np.clip(t / 0.001, 0, 1)


# ---------------------------------------------------------------- the mixing desk

class Track:
    def __init__(self, bpm, bars, room=2.0, tail=4.5):
        self.beat = 60 / bpm
        self.bar = 4 * self.beat
        self.bars = bars
        n = int((bars * self.bar + tail) * SR)
        self.dry = np.zeros((n, 2))
        self.send = np.zeros((n, 2))
        self.room = room

    def add(self, sound, bar, beat, gain, pan=0.0, wet=0.25, loose=0.004):
        """Puts a sound at a bar and beat, from left (-1) to right (1), with some of it sent to the room."""
        i = max(0, int((bar * self.bar + beat * self.beat + (rng.uniform(-loose, loose) if loose else 0)) * SR))
        x = sound[:len(self.dry) - i]
        both = np.stack([x * np.cos((pan + 1) * np.pi / 4), x * np.sin((pan + 1) * np.pi / 4)], axis=1) * gain * 1.2
        self.dry[i:i + len(x)] += both
        self.send[i:i + len(x)] += both * wet

    def master(self, loudness=0.15):
        t = clock(self.room)
        out = self.dry.copy()
        for side in (0, 1):
            ring = filtered(rng.standard_normal(len(t)), 180, 5200) * np.exp(-t * 6.2 / self.room) * np.clip(t / 0.012, 0, 1)
            ring /= np.sqrt(np.sum(ring ** 2))
            size = 2 ** int(np.ceil(np.log2(len(out) + len(ring))))
            out[:, side] += np.fft.irfft(np.fft.rfft(self.send[:, side], size) * np.fft.rfft(ring, size), size)[:len(out)]
            out[:, side] = filtered(out[:, side], 32, 15500)
        # Louder passages are held back a little, so that a film's music stays level under its narration.
        level = np.sqrt(np.convolve(np.mean(out ** 2, axis=1), np.ones(SR // 5) / (SR // 5), 'same') + 1e-9)
        typical = np.sqrt(np.mean(out ** 2))
        out *= (np.maximum(level / typical, 0.5) ** -0.35)[:, None]
        out *= loudness / np.sqrt(np.mean(out ** 2))
        out = np.tanh(out * 1.15) / 1.15
        fade = int(2.2 * SR)
        out[-fade:] *= (np.linspace(1, 0, fade) ** 1.6)[:, None]
        out[:200] *= np.linspace(0, 1, 200)[:, None]
        return out * min(1.0, 0.89 / np.abs(out).max())


def spread(i, count, width=0.5):
    return 0.0 if count < 2 else width * (2 * i / (count - 1) - 1)


# ---------------------------------------------------------------- the five tracks

def calm():
    """72 beats a minute in D major: a slow, open four-chord turn on pads and electric piano, with a sparse tune above it."""
    m = Track(72, 20, room=3.0, tail=6)
    chords = [(38, [57, 61, 64, 66]), (35, [57, 62, 66, 69]), (43, [55, 59, 62, 66]), (45, [57, 59, 62, 64])]
    order = [0, 2, 3, 2, 1, 2, 3, 1]
    tune = {0: [(0, 78, 2), (2, 76, 1), (3, 74, 1)], 1: [(0, 73, 1.5), (1.5, 74, 2.5)], 2: [(0, 71, 2), (2, 74, 1), (3, 76, 1)], 3: [(0, 76, 3), (3, 73, 1)],
            4: [(0, 78, 1.5), (1.5, 81, 1.5), (3, 78, 1)], 5: [(0, 76, 2), (2, 74, 2)], 6: [(0, 74, 1), (1, 73, 1), (2, 71, 2)], 7: [(0, 69, 2), (2, 73, 2)]}
    for b in range(m.bars):
        root, notes = chords[b % 4]
        for i, n in enumerate(notes):
            m.add(pad(n, m.bar, 0.9), b, 0, 0.08, spread(i, 4, 0.6), 0.5)
        m.add(pad(root + 12, m.bar, 0.3), b, 0, 0.1, 0, 0.3)
        if b >= 2:
            m.add(bass(root, m.beat * 2.8), b, 0, 0.12, 0, 0.05)
        if b >= 1:
            for i, k in enumerate(order):
                if b < 4 and i % 2:
                    continue
                m.add(piano(notes[k] + 12, m.beat * 0.9, 0.5 + 0.15 * (i == 0)), b, i / 2, 0.085 * rng.uniform(0.85, 1.1), spread(k, 4, 0.35), 0.45, 0.008)
        if 6 <= b < 18:
            for beat, n, length in tune[(b - 6) % 8]:
                m.add(piano(n, m.beat * length, 0.7), b, beat, 0.12, 0.12, 0.55, 0.01)
    for i, n in enumerate([50, 57, 62, 66, 69, 74]):
        m.add(piano(n, 4.5, 0.35), m.bars, i * 0.14, 0.13, spread(i, 6, 0.4), 0.6)
        m.add(pad(n, 3.4, 0.5), m.bars, 0, 0.055, spread(i, 6, 0.6), 0.6)
    return m.master(0.135)


def confident():
    """98 beats a minute in A major: a steady walking pulse of muted strings and bass, drums that enter one by one, and a short firm tune."""
    m = Track(98, 28, room=1.6)
    chords = [(33, [57, 61, 64, 69]), (40, [56, 59, 64, 68]), (42, [57, 61, 66, 69]), (38, [57, 62, 66, 69])]
    riff = [0, 2, 1, 2, 3, 2, 1, 2]
    tune = {0: [(0, 73, 1), (1, 76, 1.5), (2.5, 73, 0.5), (3, 71, 1)], 1: [(0, 71, 2.5), (3, 68, 1)], 2: [(0, 69, 1), (1, 73, 1.5), (2.5, 69, 0.5), (3, 71, 1)], 3: [(0, 74, 1.5), (1.5, 73, 0.5), (2, 71, 2)]}
    for b in range(m.bars):
        root, notes = chords[b % 4]
        full, last = b >= 8 and not 16 <= b < 18, b >= m.bars - 4
        for i, n in enumerate(notes):
            m.add(pad(n, m.bar, 0.8), b, 0, 0.05 if b < 4 else 0.062, spread(i, 4, 0.7), 0.35)
        for i in range(8):
            m.add(pluck(notes[riff[i]] + (12 if b >= 12 and i % 4 == 0 else 0), 0.45, 0.9 if b < 8 else 1.2), b, i / 2, 0.17 * (1.12 if i % 4 == 0 else rng.uniform(0.8, 0.95)), -0.35 if i % 2 else 0.35, 0.25)
        if b >= 4:
            for beat, length in ((0, 1.4), (1.5, 0.45), (2, 1.4), (3.5, 0.45)):
                m.add(bass(root + (12 if beat == 3.5 else 0), m.beat * length), b, beat, 0.2, 0, 0.04)
            m.add(kick(), b, 0, 0.34, 0, 0.04, 0)
            m.add(kick(), b, 2, 0.31, 0, 0.04, 0)
        if full:
            m.add(clap(), b, 1, 0.2, 0.05, 0.25, 0)
            m.add(clap(), b, 3, 0.22, 0.05, 0.25, 0)
            for i in range(8):
                m.add(shaker(), b, i / 2, 0.1 * (1.3 if i % 2 else 0.8), 0.4, 0.12)
        if b >= 8:
            for beat, n, length in tune[b % 4]:
                m.add(piano(n, m.beat * length, 0.75), b, beat, 0.13, -0.1, 0.35)
                if last:
                    m.add(piano(n + 12, m.beat * length, 0.5), b, beat, 0.07, 0.25, 0.4)
    for i, n in enumerate([45, 57, 61, 64, 69, 73]):
        m.add(piano(n, 3.4, 0.7), m.bars, 0, 0.14, spread(i, 6, 0.4), 0.45)
        m.add(pad(n, 2.6, 0.8), m.bars, 0, 0.05, spread(i, 6, 0.7), 0.5)
    m.add(bass(33, 2.4), m.bars, 0, 0.24, 0, 0.05)
    m.add(kick(1.4), m.bars, 0, 0.36, 0, 0.2, 0)
    return m.master()


def dramatic():
    """84 beats a minute in D minor: a bowed pattern that never lets go, low drums, and strings that climb until they open out."""
    m = Track(84, 24, room=2.6, tail=6)
    chords = [(38, [62, 65, 69]), (34, [62, 65, 70]), (41, [60, 65, 69]), (36, [60, 64, 67])]
    figure = [0, 2, 1, 2, 0, 2, 1, 2]
    climb = {0: [(0, 74, 4)], 1: [(0, 77, 2), (2, 74, 2)], 2: [(0, 72, 3), (3, 77, 1)], 3: [(0, 76, 4)], 4: [(0, 81, 3), (3, 79, 1)], 5: [(0, 77, 2), (2, 82, 2)], 6: [(0, 81, 3), (3, 77, 1)], 7: [(0, 79, 4)]}
    for b in range(m.bars):
        root, notes = chords[b % 4]
        rise = min(1.0, 0.45 + b / 26)
        for n in (root, root + 12, root + 19):
            m.add(pad(n, m.bar, 0.5 + 0.6 * rise), b, 0, 0.1 * rise, spread([root, root + 12, root + 19].index(n), 3, 0.5), 0.4)
        for i in range(8):
            if b < 2 and i % 2:
                continue
            note = notes[figure[i]] - (12 if b < 8 else 0)
            m.add(strings(note, m.beat * 0.42, 0.7 + 0.6 * rise), b, i / 2, 0.15 * rise * (1.25 if i % 4 == 0 else 0.9), -0.3, 0.3)
            if b >= 12:
                m.add(strings(notes[figure[(i + 1) % 8]], m.beat * 0.2, 1.1), b, i / 2 + 0.25, 0.075, 0.4, 0.3)
        if b >= 4:
            m.add(tom(38), b, 0, 0.3 * rise, 0, 0.35, 0)
            m.add(tom(38), b, 2.5, 0.17 * rise, -0.15, 0.35, 0)
            if b % 4 == 3:
                for i, n in enumerate((43, 43, 41, 38)):
                    m.add(tom(n), b, 3 + i / 4, (0.12 + 0.04 * i) * rise, spread(i, 4, 0.4), 0.35, 0)
        if b >= 8:
            for beat, n, length in climb[(b - 8) % 8]:
                m.add(pad(n, m.beat * length, 1.2), b, beat, 0.085 * rise, 0.25, 0.55)
                m.add(pad(n - 12, m.beat * length, 0.9), b, beat, 0.05 * rise, -0.25, 0.5)
    for i, n in enumerate([26, 38, 50, 57, 62, 69, 74]):
        m.add(pad(n, 3.6, 1.0), m.bars, 0, 0.095, spread(i, 7, 0.6), 0.6)
    m.add(tom(33), m.bars, 0, 0.42, 0, 0.5, 0)
    return m.master(0.15)


def original():
    """106 beats a minute in E minor: a curious, light-footed figure on wooden bars, finger snaps and a soft bass."""
    m = Track(106, 30, room=1.4)
    chords = [(40, [64, 67, 71, 74]), (36, [64, 67, 71, 76]), (43, [62, 67, 71, 74]), (38, [62, 66, 69, 74])]
    hits = [(0, 0), (0.75, 2), (1.5, 1), (2, 3), (2.75, 2), (3.25, 1), (3.5, 2)]
    answer = {0: [(0.5, 83), (1, 81), (2.5, 79)], 1: [(0.5, 79), (1.5, 76)], 2: [(0.5, 83), (1, 86), (2.5, 83)], 3: [(0.5, 81), (1.5, 78), (3, 81)]}
    for b in range(m.bars):
        root, notes = chords[b % 4]
        for beat, k in hits:
            m.add(mallet(notes[k]), b, beat, 0.22 * rng.uniform(0.85, 1.1), spread(k, 4, 0.45), 0.25)
        if b >= 2:
            for beat, length in ((0, 1.2), (1.75, 0.5), (2.5, 1.1)):
                m.add(bass(root if beat != 1.75 else root + 7, m.beat * length), b, beat, 0.2, 0, 0.05)
        if b >= 4:
            m.add(snap(), b, 1, 0.24, 0.2, 0.3, 0)
            m.add(snap(), b, 3, 0.26, 0.2, 0.3, 0)
        if b >= 8:
            for i in range(16):
                m.add(shaker(0.045), b, i / 4, 0.075 * (1.35 if i % 4 == 2 else 0.75), -0.4, 0.1)
            m.add(kick(0.8), b, 0, 0.26, 0, 0.04, 0)
            m.add(kick(0.8), b, 2.5, 0.2, 0, 0.04, 0)
        if b >= 6 and (b // 4) % 2:
            for beat, n in answer[b % 4]:
                m.add(mallet(n, 1.1), b, beat, 0.14, -0.3, 0.45)
                m.add(piano(n - 12, m.beat * 0.8, 0.4), b, beat, 0.07, 0.3, 0.4)
        if b >= 12:
            for i, n in enumerate(notes):
                m.add(pad(n - 12, m.bar, 0.6), b, 0, 0.04, spread(i, 4, 0.7), 0.4)
    for i, n in enumerate([52, 64, 67, 71, 74, 79]):
        m.add(mallet(n, 2.2), m.bars, i * 0.09, 0.26, spread(i, 6, 0.4), 0.5)
        m.add(piano(n, 2.6, 0.4), m.bars, i * 0.09, 0.07, spread(i, 6, 0.4), 0.5)
    m.add(bass(40, 2), m.bars, 0, 0.22, 0, 0.05)
    return m.master()


def uplifting():
    """118 beats a minute in C major: bright plucked chords over a dancing beat, a pause for breath, and a tune that lifts at the end."""
    m = Track(118, 34, room=1.9)
    chords = [(41, [60, 65, 69, 72]), (43, [62, 67, 71, 74]), (45, [60, 64, 69, 72]), (36, [60, 64, 67, 72])]
    beats = [0, 0.75, 1.5, 2, 2.75, 3.5]
    tune = {0: [(0, 77, 1), (1, 76, 0.5), (1.5, 74, 0.5), (2, 72, 2)], 1: [(0, 74, 1.5), (1.5, 76, 0.5), (2, 79, 2)], 2: [(0, 76, 1), (1, 74, 0.5), (1.5, 72, 0.5), (2, 69, 2)], 3: [(0, 72, 1.5), (1.5, 74, 0.5), (2, 76, 2)]}
    for b in range(m.bars):
        root, notes = chords[b % 4]
        breath = 18 <= b < 20
        for i, n in enumerate(notes):
            m.add(pad(n, m.bar, 0.9), b, 0, 0.055 if b < 4 else 0.068, spread(i, 4, 0.75), 0.4)
        for j, beat in enumerate(beats):
            if b < 2 and j % 3:
                continue
            for i, n in enumerate(notes[1:]):
                m.add(pluck(n + 12 * (b >= 20), 0.42, 1.5), b, beat, (0.075 if breath else 0.1) * (1.15 if j in (0, 3) else 0.9), spread(i, 3, 0.55), 0.3)
        if b >= 4 and not breath:
            for beat in range(4):
                m.add(kick(), b, beat, 0.3, 0, 0.03, 0)
                m.add(bass(root, m.beat * 0.42), b, beat + 0.5, 0.21, 0, 0.03)
        if b >= 8 and not breath:
            m.add(clap(), b, 1, 0.2, -0.05, 0.3, 0)
            m.add(clap(), b, 3, 0.21, -0.05, 0.3, 0)
            for i in range(8):
                m.add(shaker(0.05), b, i / 2, 0.1 * (1.4 if i % 2 else 0.7), 0.35, 0.1)
        if b >= 8:
            for beat, n, length in tune[b % 4]:
                m.add(piano(n, m.beat * length, 0.7), b, beat, 0.12, 0.1, 0.4)
                if b >= 20:
                    m.add(piano(n + 12, m.beat * length, 0.55), b, beat, 0.075, -0.25, 0.45)
                    m.add(pad(n, m.beat * length, 1.2), b, beat, 0.045, 0.2, 0.5)
    for i, n in enumerate([36, 48, 60, 64, 67, 72, 76]):
        m.add(piano(n, 3.4, 0.6), m.bars, i * 0.05, 0.13, spread(i, 7, 0.4), 0.5)
        m.add(pad(n, 2.8, 0.9), m.bars, 0, 0.05, spread(i, 7, 0.7), 0.5)
    m.add(kick(1.4), m.bars, 0, 0.34, 0, 0.25, 0)
    return m.master(0.155)


# ---------------------------------------------------------------- the effects

def even(x, peak=0.85):
    return x / np.abs(x).max() * peak


def click(at, seconds, bands, thud):
    """A small mechanical sound: a burst of noise and a low knock for each (moment, strength)."""
    t = clock(seconds)
    y = np.zeros(len(t))
    for moment, strength in at:
        u = t - moment
        on = u >= 0
        y += strength * on * (noise(seconds, *bands) * np.exp(-np.maximum(u, 0) * 420) + 0.5 * np.sin(TAU * thud * u) * np.exp(-np.maximum(u, 0) * 130))
    return y


def whoosh(seconds, peak_at, low, high, width=0.55, rise=2.2, fall=2.2):
    """Moving air: noise whose pitch goes from `low` to `high` to `low` again, loudest at `peak_at` seconds."""
    n = int(seconds * SR)
    hop, size = 256, 1024
    win = np.hanning(size)
    f = np.fft.rfftfreq(size, 1 / SR)
    y = np.zeros(n + size)
    air = rng.standard_normal(n + size)
    for i in range(0, n, hop):
        t = i / SR
        near = (t / peak_at) ** rise if t < peak_at else max(0.0, (seconds - t) / (seconds - peak_at)) ** fall
        centre = low * (high / low) ** near
        band = np.exp(-(np.log2(np.maximum(f, 20) / centre) / width) ** 2)
        y[i:i + size] += np.fft.irfft(np.fft.rfft(air[i:i + size] * win) * band, size) * win * near
    return y[:n] * np.clip((seconds - clock(seconds)) / 0.02, 0, 1)


def pop():
    t = clock(0.17)
    f = 240 + 620 * np.exp(-t * 60)
    return np.sin(TAU * np.cumsum(f) / SR) * np.exp(-t * 34) * np.clip(t / 0.0012, 0, 1)


def typing():
    at, now = [], 0.01
    while now < 1.55:
        at.append((now, rng.uniform(0.45, 1.0)))
        now += rng.choice([0.085, 0.1, 0.115, 0.15, 0.21], p=[0.25, 0.3, 0.25, 0.14, 0.06])
    return sum(click([hit], 1.65, (rng.uniform(1300, 1900), 7000), rng.uniform(190, 260)) for hit in at)


EFFECTS = {
    'mouse_click': lambda: click([(0.02, 1.0), (0.105, 0.55)], 0.2, (1800, 9000), 310),
    'pop': pop,
    'type_tick': lambda: click([(0.01, 1.0)], 0.1, (1500, 8000), 240),
    'type_tick_soft': lambda: click([(0.01, 1.0)], 0.1, (900, 3800), 200),
    'typing_run': typing,
    'whoosh_fast_swipe': lambda: whoosh(0.42, 0.297, 500, 3600),
    'whoosh_pass_by': lambda: whoosh(1.07, 0.52, 260, 1900, 0.7),
    'whoosh_deep_swoop': lambda: whoosh(0.87, 0.317, 90, 620, 0.8),
    'whoosh_reverse_swell': lambda: whoosh(1.07, 1.0, 300, 2600, 0.6, rise=2.8, fall=0.8),
    'whoosh_slow_airy': lambda: whoosh(1.67, 0.82, 700, 2400, 0.9, rise=1.7, fall=1.7),
}
MUSIC = {f.__name__: f for f in (calm, confident, dramatic, original, uplifting)}


def save(path, x):
    x = x if x.ndim == 2 else x[:, None]
    with wave.open(path, 'wb') as w:
        w.setnchannels(x.shape[1])
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((np.clip(x, -1, 1) * 32767).astype('<i2').tobytes())


if __name__ == '__main__':
    if len(sys.argv) < 2:
        sys.exit(__doc__)
    folder, wanted = sys.argv[1], set(sys.argv[2:])
    os.makedirs(folder, exist_ok=True)
    for name, make in {**{f'music_{k}': v for k, v in MUSIC.items()}, **EFFECTS}.items():
        if wanted and name not in wanted:
            continue
        # Each sound has numbers of its own, so making one alone gives the same file as making them all.
        rng = np.random.default_rng([20261230, *name.encode()])
        sound = make()
        save(os.path.join(folder, f'{name}.wav'), sound if name in {f'music_{k}' for k in MUSIC} else even(sound))
        print(f'{name}: {len(sound) / SR:.1f} s')
