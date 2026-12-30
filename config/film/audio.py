#!/usr/bin/env python3
"""Mix the sound track of a workshop's concept film: a music bed fitted to the film's length plus a sound effect at each cue, and the
narration's voice over it, the music ducked while the voice speaks.

Usage: python3 audio.py <cues.json> <out.wav> <music> <assets-dir>
  cues.json   {"duration": seconds, "cues": [{"t": seconds, "name": "pop", "gain": 0.2, "pitch": 1.0, "maxdur": 1.2, "pan": 0.0}, ...],
               "voice": [{"t": seconds, "file": "line.wav"}, ...]}
              (the film engine's window.CUES after init(), with its window.DURATION; voice is optional: each line of the narration as a
              44.1 kHz mono WAV, where it starts)
  music       calm | confident | dramatic | original | uplifting
  assets-dir  a folder with music_<name>.wav (44.1 kHz stereo, 16-bit) and the sound effects as <name>.wav

The music and the effects are made by compose.py, beside this file. The music is lengthened by repeating a middle passage across a crossfade
chosen where the music matches itself, or shortened from its start, so that it keeps its own ending; the effects are placed so that
their peak lands on the cue. Needs numpy.
"""
import json, os, sys, wave
import numpy as np

SR = 44100
LEAD = {'mouse_click': 0.02, 'type_tick': 0.01, 'type_tick_soft': 0.01, 'typing_run': 0.01, 'pop': 0.0}
PEAK = {'whoosh_fast_swipe': 0.297, 'whoosh_pass_by': 0.52, 'whoosh_deep_swoop': 0.317, 'whoosh_reverse_swell': 1.0, 'whoosh_slow_airy': 0.82}
# The voice: every line at the same loudness (RMS), as loud as the track itself is overall, and this far above what plays under it; the
# music dips as deep as that needs (to no less than MAX_DIP and no more than MIN_DIP of its level), starting a little before each line and
# coming back slowly after it.
VOICE_OVER_BED, MIN_DIP, MAX_DIP, DUCK_IN, DUCK_OUT = 3.2, 0.45, 0.12, 0.18, 0.5


def track_level(under):
    """How loud the voice is: as loud as the music and effects are overall (RMS), never quieter than a quiet track's floor."""
    return max(0.06, float(np.sqrt(np.mean(under ** 2))))


def load(assets, name):
    with wave.open(os.path.join(assets, name)) as w:
        x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768.0
        x = x.reshape(-1, w.getnchannels())
    return np.repeat(x, 2, axis=1) if x.shape[1] == 1 else x


def feats(mono, hop):
    n = 4096
    win = np.hanning(n).astype(np.float32)
    edges = np.unique(np.round(np.geomspace(2, n // 2, 41)).astype(int))
    out = []
    for i in range(0, len(mono) - n, hop):
        sp = np.abs(np.fft.rfft(mono[i:i + n] * win))
        out.append(np.log1p(40 * np.array([sp[edges[k]:edges[k + 1]].mean() for k in range(len(edges) - 1)])))
    f = np.array(out, np.float32)
    return f / (np.linalg.norm(f, axis=1, keepdims=True) + 1e-6)


def extend(music, dur):
    """Music of exactly `dur` seconds that keeps the track's own ending."""
    n = int(dur * SR)
    if dur <= len(music) / SR + 0.05:
        start = len(music) - n
        out = music[max(0, start):].copy()
        f = int(0.5 * SR)
        if start > 0:
            out[:f] *= np.linspace(0, 1, f)[:, None]
        return np.concatenate([out, np.zeros((max(0, n - len(out)), 2), np.float32)])[:n]
    extra = dur - len(music) / SR
    mono = music.mean(axis=1)
    hop = SR // 10
    f = feats(mono, hop)
    w = 12
    best = (-1.0, None, None)
    for lf in range(int(np.ceil(extra * 10)), int((extra + 5.0) * 10) + 1):
        for af in range(lf + 80, min(len(f) - w - 1, 540)):
            bf = af - lf
            if bf < 40:
                continue
            s = float((f[af - w:af + w] * f[bf - w:bf + w]).sum(axis=1).mean())
            if s > best[0]:
                best = (s, af / 10.0, lf / 10.0)
    if best[1] is None:
        # Too short to find a passage to repeat: loop the whole track with a crossfade.
        reps = int(np.ceil(dur / (len(music) / SR))) + 1
        return np.concatenate([music] * reps)[:n]
    _, a, length = best
    b = a - length
    x = int(1.6 * SR)
    ai, bi = int(a * SR), int(b * SR)
    env = np.convolve(np.abs(mono), np.ones(441) / 441, 'same')
    d = np.diff(env, prepend=env[0])
    d[d < 0] = 0
    seg = d[ai - SR:ai + SR]
    bestc, bests = -1.0, 0
    for sft in range(-int(0.12 * SR), int(0.12 * SR), 110):
        c = float(np.dot(seg, d[bi + sft - SR:bi + sft + SR]))
        if c > bestc:
            bestc, bests = c, sft
    bi += bests
    th = np.linspace(0, np.pi / 2, x)[:, None]
    cross = music[ai - x // 2:ai + x - x // 2] * np.cos(th) + music[bi - x // 2:bi + x - x // 2] * np.sin(th)
    out = np.concatenate([music[:ai - x // 2], cross, music[bi + x - x // 2:]])
    over = len(out) - n
    if over > 0:
        out = out[over:].copy()
        fade = int(0.6 * SR)
        out[:fade] *= np.linspace(0, 1, fade)[:, None]
    elif over < 0:
        out = np.concatenate([out, np.zeros((-over, 2), np.float32)])
    return out[:n]


def place_voice(lines, n, level):
    """The narration's voice on the film's clock (mono), each line at the loudness `level` (RMS), and where each line is."""
    v = np.zeros(n, np.float32)
    spans = []
    for line in lines:
        with wave.open(line['file']) as w:
            x = np.frombuffer(w.readframes(w.getnframes()), np.int16).astype(np.float32) / 32768.0
            if w.getnchannels() > 1:
                x = x.reshape(-1, w.getnchannels()).mean(axis=1)
            if w.getframerate() != SR:
                x = np.interp(np.arange(0, len(x), w.getframerate() / SR), np.arange(len(x)), x).astype(np.float32)
        i = int(round(float(line['t']) * SR))
        k = min(len(x), n - i)
        if i < 0 or k <= 0:
            continue
        x = x[:k].copy()
        spoken = np.abs(x) > 0.01
        rms = float(np.sqrt(np.mean(x[spoken] ** 2))) if spoken.any() else 0.0
        if rms > 1e-4:
            x *= level / rms
        f = min(int(0.01 * SR), k)
        x[:f] *= np.linspace(0, 1, f)
        x[-f:] *= np.linspace(1, 0, f)
        v[i:i + k] += x
        spans.append((i, k))
    return v, spans


def dips(under, spans, n, level):
    """How loud what plays under the voice may stay at each moment: under each line, low enough for the voice to sit VOICE_OVER_BED above it."""
    g = np.ones(n, np.float32)
    for i, k in spans:
        u = float(np.sqrt(np.mean(under[i:i + k] ** 2)))
        keep = float(np.clip(level / (VOICE_OVER_BED * max(u, 1e-4)), MAX_DIP, MIN_DIP))
        a, b = max(0, i - int(DUCK_IN * SR)), min(n, i + k + int(0.15 * SR))
        g[a:b] = np.minimum(g[a:b], keep)
    # The dip eases in before each line and back out after it, rather than jumping: the mean over half a second around each moment (the
    # window np.convolve(..., 'same') would take), worked out from a running sum so that a long film mixes in a fraction of a second.
    w = int(DUCK_OUT * SR)
    pad = np.concatenate([np.ones(w, np.float32), g, np.ones(w, np.float32)])
    c = np.concatenate([[0.0], np.cumsum(pad, dtype=np.float64)])
    s = w - w // 2
    return ((c[s + w:s + w + n] - c[s:s + n]) / w).astype(np.float32)


def finish(m, out_path):
    a = np.abs(m)
    m = np.where(a > 0.9, np.sign(m) * (0.9 + 0.1 * np.tanh((a - 0.9) / 0.1)), m)
    m = m / max(float(np.abs(m).max()), 1e-6) * 0.89
    t = int(SR * 0.03)
    m[-t:] *= np.linspace(1, 0, t)[:, None]
    with wave.open(out_path, 'wb') as w:
        w.setnchannels(2)
        w.setsampwidth(2)
        w.setframerate(SR)
        w.writeframes((m * 32767).astype(np.int16).tobytes())


def mix(cues_path, out_path, music, assets):
    with open(cues_path, encoding='utf-8') as fh:
        c = json.load(fh)
    dur = float(c['duration'])
    n = int(dur * SR)
    bed = extend(load(assets, f'music_{music}.wav'), dur) * 0.85
    fx = np.zeros((n, 2), np.float32)
    cache = {}
    rng = np.random.default_rng(7)
    for cue in c['cues']:
        name = cue['name']
        path = os.path.join(assets, name + '.wav')
        if not os.path.exists(path):
            continue
        if name not in cache:
            cache[name] = load(assets, name + '.wav')[:, 0]
        x = cache[name]
        pitch = cue.get('pitch', 1.0) * (rng.uniform(0.97, 1.03) if name in ('pop', 'type_tick', 'type_tick_soft') else 1.0)
        if pitch != 1.0:
            x = np.interp(np.arange(0, len(x) - 1, pitch), np.arange(len(x)), x).astype(np.float32)
        if cue.get('maxdur'):
            x = x[:int(cue['maxdur'] * SR)].copy()
            f = min(int(0.03 * SR), len(x))
            x[-f:] *= np.linspace(1, 0, f)
        i = int(round((cue['t'] - (PEAK[name] if name in PEAK else LEAD.get(name, 0) / pitch)) * SR))
        if i < 0:
            x, i = x[-i:], 0
        k = min(len(x), n - i)
        pan = cue.get('pan', 0.0)
        if k > 0:
            fx[i:i + k, 0] += x[:k] * cue['gain'] * np.sqrt(1 - pan)
            fx[i:i + k, 1] += x[:k] * cue['gain'] * np.sqrt(1 + pan)
    if c.get('voice'):
        under = bed.mean(axis=1)
        level = track_level(under + fx.mean(axis=1))
        v, spans = place_voice(c['voice'], n, level)
        bed = bed * dips(under, spans, n, level)[:, None]
        finish(bed + fx + v[:, None], out_path)
    else:
        finish(bed + fx, out_path)


if __name__ == '__main__':
    if len(sys.argv) != 5:
        sys.exit(__doc__)
    mix(*sys.argv[1:])
    print('OK')
