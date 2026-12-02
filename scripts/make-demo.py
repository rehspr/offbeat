"""Build the original 40-second Offbeat synth study as a mono WAV."""
import math
import pathlib
import random
import struct
import wave

rate = 22050
rng = random.Random(198)
root = pathlib.Path(__file__).resolve().parents[1]
path = root / "public" / "demo" / "signal-noise.wav"
path.parent.mkdir(parents=True, exist_ok=True)
melody = [57, 64, 69, 71, 60, 67, 72, 76, 55, 62, 67, 69, 53, 60, 65, 69]
sine = lambda hz, time: math.sin(math.tau * hz * time)
freq = lambda note: 440 * 2 ** ((note - 69) / 12)
samples = bytearray()
for frame in range(rate * 40):
    t = frame / rate
    beat = t % .5
    step = int(t * 4)
    pulse = t % .25
    bar = int(t / 2)
    root_note = melody[(bar // 2 % 4) * 4]
    note = melody[(bar // 2 % 4) * 4 + [0, 2, 1, 3, 2, 1, 3, 1][step % 8]]
    noise = rng.uniform(-1, 1)
    kick = .36 * math.sin(math.tau * (42 * beat + 1.5 * (1 - math.exp(-35 * beat)))) * math.exp(-17 * beat)
    hat = .08 * noise * math.exp(-85 * pulse)
    snare = .09 * noise * math.exp(-29 * beat) * (int(t * 2) % 2)
    pluck = .15 * (sine(freq(note), pulse) + .22 * sine(freq(note) * 2, pulse)) * math.exp(-10 * pulse) * min(1, pulse * 350)
    bass = .20 * sine(freq(root_note - 24), t) * min(1, beat * 100) * math.exp(-3 * beat)
    pad = .025 * sum(sine(freq(root_note + i), t) + sine(freq(root_note + i) * 1.002, t) for i in (0, 7, 12))
    gain = min(1, t * 20, (40 - t) / 2.5)
    samples.extend(struct.pack("<h", int(30000 * gain * (kick + hat + snare + pluck + bass + pad))))
with wave.open(str(path), "wb") as output:
    output.setparams((1, 2, rate, 0, "NONE", "not compressed"))
    output.writeframes(samples)
