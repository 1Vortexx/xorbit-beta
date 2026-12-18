"""Render an original stereo trailer score. Requires only Python's standard library."""
import json
import math
import random
import sys
import wave
from array import array

RATE = 44100
TAU = math.tau
DURATION = float(sys.argv[2])
LENGTH = round(DURATION * RATE)
left, right = array("f", [0]) * LENGTH, array("f", [0]) * LENGTH
rng = random.Random(8561)


def mix(start, seconds, level, pan, sound):
    at = round(start * RATE)
    lpan = math.sqrt((1 - pan) / 2) * level
    rpan = math.sqrt((1 + pan) / 2) * level
    for offset in range(min(round(seconds * RATE), LENGTH - at)):
        t = offset / RATE
        sample = sound(t)
        left[at + offset] += sample * lpan
        right[at + offset] += sample * rpan


def pad(start, length, notes, level):
    for idx, frequency in enumerate(notes):
        def sound(t, f=frequency):
            envelope = min(1, t / 1.4, (length - t) / 1.6)
            swell = .85 + .15 * math.sin(t * .8)
            return envelope * swell * (
                .58 * math.sin(TAU * f * t + .2 * math.sin(t * 1.5))
                + .26 * math.sin(TAU * f * 1.003 * t)
                + .12 * math.sin(TAU * f * 2 * t + .12 * math.sin(t * 1.2))
            )
        mix(start, length, level, [-.45, .3, .08][idx], sound)


def struck(t, f):
    phase = TAU * f * t
    return min(1, 240 * t) * (
        .65 * math.exp(-3.4 * t) * math.sin(phase)
        + .23 * math.exp(-5.4 * t) * math.sin(phase * 2.008)
        + .11 * math.exp(-9.5 * t) * math.sin(phase * 3.97)
    )


def boom(t):
    phase = TAU * (46 * t + 4.9 * (1 - math.exp(-9 * t)))
    return min(1, t * 130) * math.exp(-4.7 * t) * math.sin(phase)


def hit(start, weight, pan=0):
    mix(start, 1.4, weight, pan, boom)
    if weight > .19:
        mix(start, .85, weight * .16, -pan,
            lambda t: min(1, t * 100) * math.exp(-9 * t) * rng.uniform(-1, 1))


# Cues follow the camera edit, including the long pickup move and its title reveal.
cues = json.loads(sys.argv[3])


def cue(shot):
    return cues[shot]["at"]


school = cue("westhaven-high")
window = cue("the-window-seat")
crew = cue("the-crew")
depot = cue("what-we-signed")
bridge = cue("no-crossing")
road = cue("highway-nine")
title = cues["highway-nine"]["endCardAt"]

for start, end, notes, level in [
    (0, 12, [55, 110, 164.81], .105),
    (10.8, 20.4, [65.41, 130.81, 196], .098),
    (19, school + 1.5, [49, 98, 146.83], .125),
    (school - .8, window + 1.2, [43.65, 87.31, 130.81], .10),
    (window - .8, crew + 1, [55, 130.81, 164.81], .113),
    (crew - .6, depot - .3, [65.41, 130.81, 196], .11),
    (depot - .1, bridge + .9, [41.20, 82.41, 130.81], .124),
    (bridge, road - .25, [36.71, 73.42, 110], .122),
    (road - .15, road + 9.0, [55, 110, 164.81], .12),
    (road + 7.8, title + 1.3, [49, 98, 146.83], .138),
    (title - .8, DURATION, [55, 130.81, 164.81], .150),
]:
    pad(start, end - start, notes, level)


def motif(start, pitches, spacing, strength=.14):
    for step, note in enumerate(pitches):
        for delay, gain, pan in [(0, 1, -.2), (.23, .28, .65), (.46, .15, -.55)]:
            mix(start + step * spacing + delay, 2.2, strength * gain, pan,
                lambda t, f=note: struck(t, f))


motif(1.9, [220, 261.63, 329.63, 293.66], 1.65)
motif(11.2, [196, 220, 261.63], 1.72, .11)
motif(19.5, [196, 246.94, 293.66], 1.6, .13)
motif(school + .8, [174.61, 220, 261.63], 1.7, .11)
motif(window + 1.2, [220, 261.63, 329.63, 293.66], 1.46)
motif(crew + 1.1, [261.63, 329.63, 392], 1.68, .13)
motif(depot + 1.1, [164.81, 196, 164.81, 155.56], 1.58, .115)
motif(bridge + 1.9, [146.83, 174.61, 130.81], 1.38, .12)
motif(road + 1.4, [220, 261.63, 329.63, 293.66], 1.60, .16)
motif(road + 10.8, [196, 246.94, 293.66, 392], 1.26, .14)
motif(title + .55, [220, 329.63, 440], 1.34, .17)

for at, weight in [(school, .145), (window, .10), (depot, .235), (bridge, .265), (road, .245), (title, .30)]:
    hit(at, weight)
for beat in range(17):
    hit(road + 4.6 + beat * .72, .133 if beat % 2 == 0 else .073, -.1 if beat % 2 else .1)

# Filtered air under the town and the growing low road tone during the last take.
wind = 0.0
for i in range(LENGTH):
    t = i / RATE
    wind = .994 * wind + .006 * rng.uniform(-1, 1)
    amount = .16 + .26 * math.exp(-((t - bridge) / 11.0) ** 2)
    rumble = min(1, max(0, (t - road) / 3)) * .027 * math.sin(TAU * 37 * t + .4 * math.sin(t * 7))
    left[i] += wind * amount + rumble
    right[i] += wind * amount * .85 + rumble

pcm = array("h")
for i, (lvalue, rvalue) in enumerate(zip(left, right)):
    t = i / RATE
    envelope = min(1, t / .85, (DURATION - t) / 1.65)
    for value in (lvalue, rvalue):
        pcm.append(round(math.tanh(value * 1.95) * envelope * 31000))
if sys.byteorder != "little":
    pcm.byteswap()
with wave.open(sys.argv[1], "wb") as out:
    out.setparams((2, 2, RATE, 0, "NONE", "not compressed"))
    out.writeframes(pcm.tobytes())
