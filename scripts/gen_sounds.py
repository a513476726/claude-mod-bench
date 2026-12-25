#!/usr/bin/env python3
"""Generate the 24 built-in notification sounds for the bench prompt-sound picker.

Open source, zero-dependency (stdlib only), deterministic: every run produces
the same bytes for the same file on every platform. Sounds are synthesised from
first principles (sine / triangle / FM / Karplus-Strong / shaped noise) and
cached into ``sounds/`` inside the project — the panel never fetches audio over
the network; it only plays ``sounds/<id>.wav`` from the plugin directory.

Usage:
    python3 scripts/gen_sounds.py                 # write sounds/<id>.wav for all 24
    python3 scripts/gen_sounds.py --force         # overwrite files that already exist
    python3 scripts/gen_sounds.py --out DIR       # write into another directory
    python3 scripts/gen_sounds.py --only bell-a   # regenerate one id
    python3 scripts/gen_sounds.py --list          # print the catalogue and exit

Style families (4 each):
    经典 bell-*      smartphone default-style bells
    清脆 chime-*     bright short chimes
    柔和 soft-*      calm, healing tones
    复古 retro-*     8-bit / arcade
    电子 tech-*      sci-fi / electronic
    自然 nature-*    woodblock, water drop, wind chime
"""

from __future__ import annotations

import argparse
import math
import os
import random
import struct
import sys
import wave
from pathlib import Path

SAMPLE_RATE = 22050
TAU = 2.0 * math.pi

# id -> (family, 中文名, English)
CATALOGUE: "list[tuple[str, str, str, str]]" = [
    ("bell-classic", "classic", "经典铃音", "Classic Bell"),
    ("bell-silver", "classic", "银铃", "Silver Bell"),
    ("bell-deep", "classic", "低沉钟声", "Deep Bell"),
    ("bell-chime", "classic", "双音铃", "Double Bell"),
    ("chime-bright", "chime", "清脆叮", "Bright Ping"),
    ("chime-drop", "chime", "玻璃珠", "Glass Bead"),
    ("chime-sparkle", "chime", "闪亮星", "Sparkle"),
    ("chime-echo", "chime", "回响清脆", "Echo Ping"),
    ("soft-warm", "soft", "暖光", "Warm Glow"),
    ("soft-harp", "soft", "竖琴", "Harp"),
    ("soft-bowl", "soft", "颂钵", "Singing Bowl"),
    ("soft-breeze", "soft", "微风", "Soft Breeze"),
    ("retro-coins", "retro", "金币", "Coins"),
    ("retro-jump", "retro", "跳跃", "Jump"),
    ("retro-power", "retro", "蓄力", "Power Up"),
    ("retro-gameover", "retro", "游戏结束", "Game Over"),
    ("tech-pulse", "tech", "脉冲", "Pulse"),
    ("tech-laser", "tech", "激光", "Laser"),
    ("tech-radio", "tech", "电台", "Radio"),
    ("tech-warp", "tech", "跃迁", "Warp"),
    ("nature-drop", "nature", "水滴", "Water Drop"),
    ("nature-wood", "nature", "木鱼", "Woodblock"),
    ("nature-wind", "nature", "风铃", "Wind Chime"),
    ("nature-cuckoo", "nature", "布谷", "Cuckoo"),
]

FAMILIES = {
    "classic": ("经典", "Classic"),
    "chime": ("清脆", "Chime"),
    "soft": ("柔和", "Soft"),
    "retro": ("复古", "Retro"),
    "tech": ("电子", "Tech"),
    "nature": ("自然", "Nature"),
}


# ---------------------------------------------------------------------------
# Signal helpers
# ---------------------------------------------------------------------------

def samples_of(seconds: float) -> int:
    return max(1, int(round(seconds * SAMPLE_RATE)))


def silence(seconds: float) -> "list[float]":
    return [0.0] * samples_of(seconds)


def sine(freq: float, seconds: float, amp: float = 1.0) -> "list[float]":
    n = samples_of(seconds)
    return [amp * math.sin(TAU * freq * i / SAMPLE_RATE) for i in range(n)]


def silence_to(buf: "list[float]", seconds: float, at: float) -> None:
    """Write `seconds` of silence into `buf` at time `at` (extending if needed)."""
    start = samples_of(at)
    need = start + samples_of(seconds)
    if need > len(buf):
        buf.extend([0.0] * (need - len(buf)))
    for i in range(samples_of(seconds)):
        buf[start + i] += 0.0


def add_at(buf: "list[float]", at_seconds: float, clip: "list[float]", gain: float = 1.0) -> "list[float]":
    """Mix `clip` into `buf` starting at `at_seconds`, growing `buf` if needed."""
    start = samples_of(at_seconds)
    need = start + len(clip)
    if need > len(buf):
        buf.extend([0.0] * (need - len(buf)))
    for i, value in enumerate(clip):
        buf[start + i] += value * gain
    return buf


def envelope(n: int, attack: float, decay: float, curve: str = "exp") -> "list[float]":
    """Attack/decay envelope of `n` samples: rises over `attack` seconds, falls over `decay`."""
    a = max(1, samples_of(attack))
    d = max(1, samples_of(decay))
    out = []
    for i in range(n):
        if i < a:
            out.append(i / a)
        else:
            x = (i - a) / d
            if x >= 1.0:
                out.append(0.0)
            elif curve == "exp":
                out.append(math.exp(-4.5 * x))
            elif curve == "lin":
                out.append(1.0 - x)
            else:  # squared
                out.append((1.0 - x) ** 2)
    return out


def apply_env(clip: "list[float]", attack: float, decay: float, curve: str = "exp") -> "list[float]":
    env = envelope(len(clip), attack, decay, curve)
    return [s * e for s, e in zip(clip, env)]


def tone(freq: float, seconds: float, amp: float, attack: float = 0.008, decay: float | None = None, curve: str = "exp") -> "list[float]":
    """A plain sine tone with an attack/decay envelope."""
    return apply_env(sine(freq, seconds, amp), attack, decay if decay is not None else seconds, curve)


def partials(freq: float, seconds: float, amp: float, ratios: "list[tuple[float, float]]", attack: float = 0.006, decay: float = 0.6, curve: str = "exp", tremolo: tuple[float, float] | None = None) -> "list[float]":
    """A bell-like stack: [(freq_ratio, partial_amp), ...] over one shared envelope."""
    n = samples_of(seconds)
    out = [0.0] * n
    for ratio, a in ratios:
        for i in range(n):
            out[i] += a * math.sin(TAU * freq * ratio * i / SAMPLE_RATE)
    if tremolo is not None:
        rate, depth = tremolo
        for i in range(n):
            out[i] *= 1.0 - depth * 0.5 * (1.0 - math.cos(TAU * rate * i / SAMPLE_RATE))
    return apply_env(out, attack, decay, curve)[:n]


def sweep(f0: float, f1: float, seconds: float, amp: float = 1.0, shape: str = "sine", attack: float = 0.005, decay: float | None = None, curve: str = "exp") -> "list[float]":
    """A continuous-frequency sweep from f0 to f1 (exponential glide)."""
    n = samples_of(seconds)
    out = [0.0] * n
    phase = 0.0
    for i in range(n):
        x = i / max(1, n - 1)
        f = f0 * ((f1 / f0) ** x)
        phase += TAU * f / SAMPLE_RATE
        if shape == "sine":
            out[i] = math.sin(phase)
        elif shape == "square":
            out[i] = 1.0 if math.sin(phase) >= 0 else -1.0
        elif shape == "tri":
            # triangle from the same phase
            p = (phase / TAU) % 1.0
            out[i] = 4.0 * abs(p - 0.5) - 1.0
        else:
            out[i] = math.sin(phase)
    return apply_env([amp * v for v in out], attack, decay if decay is not None else seconds, curve)


def noise_burst(seconds: float, amp: float, seed: int, attack: float = 0.004, decay: float | None = None, curve: str = "exp", lowpass: float | None = None) -> "list[float]":
    """White noise shaped by an A/D envelope, optionally one-pole low-passed."""
    rng = random.Random(seed)
    n = samples_of(seconds)
    raw = [rng.uniform(-1.0, 1.0) for _ in range(n)]
    if lowpass is not None and 0.0 < lowpass < 1.0:
        filtered = []
        prev = 0.0
        for v in raw:
            prev = prev + lowpass * (v - prev)
            filtered.append(prev * (1.0 / max(0.001, lowpass)) * lowpass)
        raw = filtered
    return apply_env([amp * v for v in raw], attack, decay if decay is not None else seconds, curve)


def pluck(freq: float, seconds: float, amp: float = 1.0, damp: float = 0.996, seed: int = 1, blend: float = 0.6) -> "list[float]":
    """Karplus-Strong plucked string (harp / wind chime body)."""
    rng = random.Random(seed)
    n = samples_of(seconds)
    period = max(2, int(round(SAMPLE_RATE / freq)))
    buf = [rng.uniform(-1.0, 1.0) for _ in range(period)]
    out = [0.0] * n
    for i in range(n):
        idx = i % period
        value = buf[idx]
        nxt = buf[(idx + 1) % period]
        buf[idx] = damp * 0.5 * (value + nxt)
        out[i] = value
    # blend in a little direct sine for pitch clarity and soften the attack
    direct = sine(freq, seconds, 1.0)
    out = [amp * ((1.0 - blend) * o + blend * d) for o, d in zip(out, direct)]
    return apply_env(out, 0.004, max(0.05, seconds * 0.85), "lin")


def fm(freq: float, seconds: float, amp: float, ratio: float = 2.0, index: float = 2.0, attack: float = 0.005, decay: float | None = None, curve: str = "exp") -> "list[float]":
    """Two-operator FM (carrier at freq, modulator at freq*ratio)."""
    n = samples_of(seconds)
    out = [0.0] * n
    for i in range(n):
        t = i / SAMPLE_RATE
        mod = index * math.sin(TAU * freq * ratio * t)
        out[i] = amp * math.sin(TAU * freq * t + mod)
    return apply_env(out, attack, decay if decay is not None else seconds, curve)


def note_freq(semitones_from_a4: float) -> float:
    return 440.0 * (2.0 ** (semitones_from_a4 / 12.0))


def finish(buf: "list[float]", peak: float = 0.86, fade_out: float = 0.03) -> "list[float]":
    """Normalise to a target peak and fade the tail to silence so a clip never clicks."""
    mx = max((abs(v) for v in buf), default=0.0)
    if mx <= 1e-9:
        return buf
    scale = peak / mx
    out = [v * scale for v in buf]
    fade = min(len(out), samples_of(fade_out))
    for i in range(fade):
        out[len(out) - fade + i] *= (fade - i) / fade
    return out


def write_wav(path: Path, samples: "list[float]") -> int:
    data = [max(-32767, min(32767, int(round(s * 32767)))) for s in samples]
    payload = struct.pack("<" + "h" * len(data), *data)
    with wave.open(str(path), "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(SAMPLE_RATE)
        w.writeframes(payload)
    return path.stat().st_size


# ---------------------------------------------------------------------------
# 24 sounds: 6 families x 4
# ---------------------------------------------------------------------------

def make_bell_classic() -> "list[float]":
    # Smartphone default-style: a clean major-third bell (E5 + G#5) with a touch of shimmer.
    buf = silence(0.0)
    add_at(buf, 0.0, partials(659.25, 0.9, 0.7, [(1.0, 1.0), (2.0, 0.28), (2.76, 0.14), (4.0, 0.07)], 0.004, 0.55))
    add_at(buf, 0.14, partials(830.61, 0.9, 0.8, [(1.0, 1.0), (2.0, 0.25), (3.0, 0.10)], 0.004, 0.5))
    add_at(buf, 0.30, partials(659.25, 0.8, 0.5, [(1.0, 1.0), (2.0, 0.2)], 0.004, 0.45))
    return finish(buf)


def make_bell_silver() -> "list[float]":
    # High silver tri-tone, quick decay.
    buf = silence(0.0)
    for i, f in enumerate([1318.51, 1567.98, 1975.53]):
        add_at(buf, i * 0.11, partials(f, 0.7, 0.7, [(1.0, 1.0), (2.0, 0.18), (3.0, 0.08)], 0.003, 0.32))
    return finish(buf)


def make_bell_deep() -> "list[float]":
    # Low, slow bell: F3 fundamental with hum + tierce, longer tail.
    buf = silence(0.0)
    add_at(buf, 0.0, partials(174.61, 1.8, 0.85, [(0.5, 0.5), (1.0, 1.0), (2.0, 0.35), (2.4, 0.22), (3.0, 0.12), (4.2, 0.06)], 0.006, 1.3))
    return finish(buf, peak=0.8, fade_out=0.06)


def make_bell_chime() -> "list[float]":
    # Two-note doorbell: C5 then G4 together, ringing.
    buf = silence(0.0)
    add_at(buf, 0.0, partials(523.25, 1.0, 0.7, [(1.0, 1.0), (2.0, 0.3), (3.0, 0.12), (4.0, 0.06)], 0.004, 0.7))
    add_at(buf, 0.16, partials(392.0, 1.2, 0.8, [(1.0, 1.0), (2.0, 0.3), (3.0, 0.12), (4.0, 0.06)], 0.004, 0.85))
    return finish(buf)


def make_chime_bright() -> "list[float]":
    # A single very bright ping with a quick upward chirp.
    buf = silence(0.0)
    add_at(buf, 0.0, sweep(1200.0, 2100.0, 0.12, 0.8, "sine", 0.002, 0.08, "exp"))
    add_at(buf, 0.0, partials(2093.0, 0.5, 0.35, [(1.0, 1.0), (2.0, 0.2)], 0.002, 0.22))
    return finish(buf)


def make_chime_drop() -> "list[float]":
    # Glass bead: three tiny high pings descending like beads on glass.
    buf = silence(0.0)
    for i, f in enumerate([2637.02, 2349.32, 2093.0]):
        add_at(buf, i * 0.06, partials(f, 0.35, 0.7, [(1.0, 1.0), (2.0, 0.15)], 0.002, 0.16))
    return finish(buf)


def make_chime_sparkle() -> "list[float]":
    # Ascending sparkle run: five fast notes, high register.
    buf = silence(0.0)
    for i, f in enumerate([1567.98, 1760.0, 2093.0, 2349.32, 2637.02]):
        add_at(buf, i * 0.045, partials(f, 0.45, 0.6 + 0.05 * i, [(1.0, 1.0), (2.0, 0.12)], 0.002, 0.22))
    return finish(buf)


def make_chime_echo() -> "list[float]":
    # A bright ping repeated with feedback-like echoes.
    buf = silence(0.0)
    for i, gain in enumerate([0.9, 0.55, 0.32, 0.18]):
        add_at(buf, i * 0.16, partials(1760.0, 0.5, gain, [(1.0, 1.0), (2.0, 0.25), (3.0, 0.1)], 0.003, 0.25))
    return finish(buf)


def make_soft_warm() -> "list[float]":
    # Warm major second pad: two soft low sines with slow attack.
    buf = silence(0.0)
    add_at(buf, 0.0, tone(392.0, 1.0, 0.55, 0.08, 0.8, "exp"))
    add_at(buf, 0.0, tone(440.0, 1.0, 0.45, 0.1, 0.85, "exp"))
    return finish(buf, peak=0.75, fade_out=0.08)


def make_soft_harp() -> "list[float]":
    # Plucked harp arpeggio: C4 E4 G4 C5.
    buf = silence(0.0)
    for i, f in enumerate([261.63, 329.63, 392.0, 523.25]):
        add_at(buf, i * 0.09, pluck(f, 0.8, 0.6, 0.995, seed=11 + i, blend=0.45))
    return finish(buf, peak=0.78, fade_out=0.06)


def make_soft_bowl() -> "list[float]":
    # Singing bowl: low fundamental with slow beating partials.
    buf = silence(0.0)
    add_at(buf, 0.0, partials(220.0, 1.8, 0.8, [(1.0, 1.0), (1.005, 0.6), (2.0, 0.2), (2.71, 0.14), (4.0, 0.06)], 0.09, 1.6, "lin"))
    return finish(buf, peak=0.72, fade_out=0.1)


def make_soft_breeze() -> "list[float]":
    # Soft filtered wind: low-passed noise swell with a gentle breathy shape.
    buf = silence(0.0)
    add_at(buf, 0.0, noise_burst(1.1, 0.5, seed=42, attack=0.25, decay=1.0, curve="exp", lowpass=0.02))
    add_at(buf, 0.0, tone(523.25, 1.0, 0.18, 0.2, 0.9, "exp"))
    return finish(buf, peak=0.6, fade_out=0.1)


def make_retro_coins() -> "list[float]":
    # 8-bit coin: two square blips, B5 then E6.
    buf = silence(0.0)
    add_at(buf, 0.0, sweep(987.77, 987.77, 0.08, 0.6, "square", 0.002, 0.08, "lin"))
    add_at(buf, 0.08, sweep(1318.51, 1318.51, 0.32, 0.6, "square", 0.002, 0.3, "exp"))
    return finish(buf, peak=0.62)


def make_retro_jump() -> "list[float]":
    # 8-bit jump: rising square sweep.
    buf = silence(0.0)
    add_at(buf, 0.0, sweep(220.0, 880.0, 0.22, 0.6, "square", 0.004, 0.22, "lin"))
    return finish(buf, peak=0.6)


def make_retro_power() -> "list[float]":
    # Power-up: fast ascending square arpeggio.
    buf = silence(0.0)
    for i, f in enumerate([261.63, 329.63, 392.0, 523.25, 659.25, 783.99]):
        add_at(buf, i * 0.055, sweep(f, f, 0.06, 0.55, "square", 0.002, 0.06, "lin"))
    return finish(buf, peak=0.6)


def make_retro_gameover() -> "list[float]":
    # Game-over: descending triangle notes, sad and final.
    buf = silence(0.0)
    for i, f in enumerate([392.0, 349.23, 329.63, 261.63]):
        add_at(buf, i * 0.16, sweep(f, f, 0.2, 0.6, "tri", 0.003, 0.2, "exp"))
    return finish(buf, peak=0.65)


def make_tech_pulse() -> "list[float]":
    # Electronic pulse: FM blip repeated twice with a short tail.
    buf = silence(0.0)
    add_at(buf, 0.0, fm(880.0, 0.14, 0.6, 2.0, 3.0, 0.002, 0.12))
    add_at(buf, 0.16, fm(880.0, 0.28, 0.6, 2.0, 3.0, 0.002, 0.25))
    return finish(buf, peak=0.62)


def make_tech_laser() -> "list[float]":
    # Laser: fast downward sweep.
    buf = silence(0.0)
    add_at(buf, 0.0, sweep(2400.0, 300.0, 0.26, 0.65, "sine", 0.002, 0.24, "exp"))
    return finish(buf, peak=0.6)


def make_tech_radio() -> "list[float]":
    # Radio: two short FM pips with a hint of static.
    buf = silence(0.0)
    add_at(buf, 0.0, fm(1046.5, 0.1, 0.55, 1.5, 1.8, 0.002, 0.09))
    add_at(buf, 0.14, fm(1568.0, 0.22, 0.55, 1.5, 1.8, 0.002, 0.2))
    add_at(buf, 0.0, noise_burst(0.4, 0.12, seed=7, attack=0.002, decay=0.35, lowpass=0.5))
    return finish(buf, peak=0.6)


def make_tech_warp() -> "list[float]":
    # Warp: rising FM sweep with shimmering modulation.
    buf = silence(0.0)
    add_at(buf, 0.0, sweep(300.0, 1800.0, 0.45, 0.6, "sine", 0.02, 0.4, "exp"))
    add_at(buf, 0.0, fm(600.0, 0.45, 0.2, 3.0, 2.0, 0.05, 0.4))
    return finish(buf, peak=0.6)


def make_nature_drop() -> "list[float]":
    # Water drop: a resonant downward-then-up blip (the classic "bloop").
    buf = silence(0.0)
    add_at(buf, 0.0, sweep(900.0, 420.0, 0.06, 0.6, "sine", 0.002, 0.05, "lin"))
    add_at(buf, 0.05, sweep(420.0, 1100.0, 0.1, 0.6, "sine", 0.002, 0.08, "exp"))
    return finish(buf, peak=0.65)


def make_nature_wood() -> "list[float]":
    # Woodblock: short resonant knock (two close partials, fast decay).
    buf = silence(0.0)
    add_at(buf, 0.0, partials(520.0, 0.25, 0.7, [(1.0, 1.0), (1.52, 0.55), (2.6, 0.3)], 0.001, 0.07, "exp"))
    add_at(buf, 0.16, partials(620.0, 0.25, 0.7, [(1.0, 1.0), (1.52, 0.55), (2.6, 0.3)], 0.001, 0.07, "exp"))
    return finish(buf, peak=0.65)


def make_nature_wind() -> "list[float]":
    # Wind chime: a few high glassy partials struck at random-ish offsets.
    buf = silence(0.0)
    for i, f in enumerate([2093.0, 2637.02, 3135.96, 3520.0]):
        add_at(buf, i * 0.07, partials(f, 0.7, 0.5, [(1.0, 1.0), (2.0, 0.2), (2.76, 0.1)], 0.002, 0.35))
    return finish(buf, peak=0.6)


def make_nature_cuckoo() -> "list[float]":
    # Cuckoo: two soft flute-like notes, descending minor third.
    buf = silence(0.0)
    add_at(buf, 0.0, partials(440.0, 0.22, 0.55, [(1.0, 1.0), (2.0, 0.12), (3.0, 0.05)], 0.02, 0.2))
    add_at(buf, 0.26, partials(349.23, 0.34, 0.55, [(1.0, 1.0), (2.0, 0.12), (3.0, 0.05)], 0.02, 0.3))
    return finish(buf, peak=0.62)


MAKERS = {
    "bell-classic": make_bell_classic,
    "bell-silver": make_bell_silver,
    "bell-deep": make_bell_deep,
    "bell-chime": make_bell_chime,
    "chime-bright": make_chime_bright,
    "chime-drop": make_chime_drop,
    "chime-sparkle": make_chime_sparkle,
    "chime-echo": make_chime_echo,
    "soft-warm": make_soft_warm,
    "soft-harp": make_soft_harp,
    "soft-bowl": make_soft_bowl,
    "soft-breeze": make_soft_breeze,
    "retro-coins": make_retro_coins,
    "retro-jump": make_retro_jump,
    "retro-power": make_retro_power,
    "retro-gameover": make_retro_gameover,
    "tech-pulse": make_tech_pulse,
    "tech-laser": make_tech_laser,
    "tech-radio": make_tech_radio,
    "tech-warp": make_tech_warp,
    "nature-drop": make_nature_drop,
    "nature-wood": make_nature_wood,
    "nature-wind": make_nature_wind,
    "nature-cuckoo": make_nature_cuckoo,
}


def main(argv: "list[str] | None" = None) -> int:
    parser = argparse.ArgumentParser(description="Generate built-in bench notification sounds (24 wav files).")
    parser.add_argument("--out", default=str(Path(__file__).resolve().parent.parent / "sounds"), help="output directory (default: <repo>/sounds)")
    parser.add_argument("--force", action="store_true", help="overwrite existing wav files")
    parser.add_argument("--only", action="append", default=[], help="generate only these ids (repeatable)")
    parser.add_argument("--list", action="store_true", help="print the catalogue and exit")
    args = parser.parse_args(argv)

    if args.list:
        for sid, family, zh, en in CATALOGUE:
            print(f"{sid:16s} {FAMILIES[family][0]}  {zh} / {en}")
        return 0

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)

    ids = [row[0] for row in CATALOGUE]
    if args.only:
        unknown = [one for one in args.only if one not in ids]
        if unknown:
            print(f"unknown sound id(s): {', '.join(unknown)}", file=sys.stderr)
            return 2
        ids = args.only

    written = 0
    for sid in ids:
        path = out_dir / f"{sid}.wav"
        if path.exists() and not args.force:
            print(f"skip   {path.name} (exists)")
            continue
        samples = MAKERS[sid]()
        size = write_wav(path, samples)
        print(f"write  {path.name}  {size:6d} bytes  {len(samples) / SAMPLE_RATE:.2f}s")
        written += 1

    print(f"done: {written} written, {len(ids) - written} skipped -> {out_dir}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
