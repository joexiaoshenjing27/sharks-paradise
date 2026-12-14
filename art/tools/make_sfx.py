import math
import os
import struct
import wave

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
OUT_DIR = os.path.join(REPO, "game", "assets", "audio")
SR = 22050


def write_wav(name: str, samples):
    os.makedirs(OUT_DIR, exist_ok=True)
    path = os.path.join(OUT_DIR, f"{name}.wav")
    with wave.open(path, "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(SR)
        frames = bytearray()
        for s in samples:
            v = max(-1.0, min(1.0, s))
            frames.extend(struct.pack("<h", int(v * 32767)))
        wf.writeframes(bytes(frames))
    print(f"[WAV] {path} ({len(samples)} samples)")


def env_exp(i, n, decay=6.0):
    t = i / max(1, n)
    return math.exp(-decay * t) * min(1.0, i / 40.0)


def make_key_click():
    n = int(SR * 0.055)
    return [0.45 * math.sin(2 * math.pi * (950 - 300 * (i / n)) * i / SR) * env_exp(i, n, 12.0) for i in range(n)]


def make_btn_press():
    n = int(SR * 0.11)
    return [0.55 * (math.sin(2 * math.pi * 520 * i / SR) * 0.6 + math.sin(2 * math.pi * 780 * i / SR) * 0.4) * env_exp(i, n, 9.0) for i in range(n)]


def make_coin():
    n = int(SR * 0.24)
    out = []
    for i in range(n):
        t = i / SR
        f = 1318.5 if t < 0.075 else 1975.5
        out.append(0.5 * math.sin(2 * math.pi * f * t) * env_exp(i, n, 6.5))
    return out


def make_win():
    notes = [523.25, 659.25, 783.99, 1046.5]
    n_note = int(SR * 0.10)
    out = []
    for idx, f in enumerate(notes):
        dur = n_note if idx < 3 else int(SR * 0.28)
        for i in range(dur):
            t = i / SR
            s = math.sin(2 * math.pi * f * t) + 0.35 * math.sin(2 * math.pi * f * 2 * t)
            out.append(0.42 * s * env_exp(i, dur, 4.5))
    return out


def make_lose():
    notes = [370.0, 311.13, 246.94]
    n_note = int(SR * 0.14)
    out = []
    for idx, f in enumerate(notes):
        dur = n_note if idx < 2 else int(SR * 0.26)
        for i in range(dur):
            t = i / SR
            s = math.sin(2 * math.pi * f * t) * 0.7 + math.sin(2 * math.pi * f * 0.5 * t) * 0.3
            out.append(0.45 * s * env_exp(i, dur, 4.0))
    return out


def make_tick():
    n = int(SR * 0.032)
    return [0.42 * math.sin(2 * math.pi * 1650 * i / SR) * env_exp(i, n, 18.0) for i in range(n)]


def make_door():
    n = int(SR * 0.38)
    out = []
    for i in range(n):
        t = i / SR
        f = 160 + 95 * (t / 0.38)
        out.append(0.42 * math.sin(2 * math.pi * f * t) * math.sin(math.pi * i / n))
    return out


def make_phone_ring():
    n = int(SR * 0.55)
    out = []
    for i in range(n):
        t = i / SR
        gate = 1.0 if ((int(t * 16) % 2) == 0) else 0.15
        s = (math.sin(2 * math.pi * 440 * t) + math.sin(2 * math.pi * 480 * t)) * 0.32 * gate
        out.append(s * min(1.0, i / 200.0) * min(1.0, (n - i) / 200.0))
    return out


def main():
    write_wav("key_click", make_key_click())
    write_wav("btn_press", make_btn_press())
    write_wav("coin", make_coin())
    write_wav("win", make_win())
    write_wav("lose", make_lose())
    write_wav("tick", make_tick())
    write_wav("door", make_door())
    write_wav("phone_ring", make_phone_ring())


if __name__ == "__main__":
    main()
