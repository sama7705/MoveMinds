"""SYNTHETIC wrist trajectories for templates, validation and tests.

Everything here is generated from simple parametric shapes plus noise. None of it is a recording
of a real person. It is used to (1) seed DollarPy templates until real recordings exist, (2)
calibrate rejection thresholds on held-out generated sequences, and (3) drive tests.

Coordinates are shoulder-normalised (origin = shoulder midpoint, unit = shoulder width, y down),
the same space app/trajectory.py produces from MediaPipe Pose landmarks.
"""

import math
import random
from typing import Callable

Sample = tuple[float, float, float]  # (t_ms, x, y)
Shape = Callable[[float], tuple[float, float]]  # u in [0, 1] → (x, y)

# Where each wrist naturally is when the hand is up beside the head (raw camera space: the
# person's right side appears on the image's left, i.e. negative x).
HAND_UP = {"right": (-1.0, -0.8), "left": (1.0, -0.8)}
HAND_DOWN = {"right": (-0.6, 1.6), "left": (0.6, 1.6)}


def _rotate(x: float, y: float, angle: float) -> tuple[float, float]:
    c, s = math.cos(angle), math.sin(angle)
    return x * c - y * s, x * s + y * c


# ---- gesture shapes (centred at 0, 0) -------------------------------------------------------

def wave_shape(cycles: float, amp: float, arc: float, tilt: float) -> Shape:
    """Side-to-side wave pivoting at the elbow: the wrist dips slightly at both ends (an arc)."""

    def f(u: float):
        s = math.sin(2 * math.pi * cycles * u)
        return _rotate(amp * s, arc * amp * s * s, tilt)

    return f


def circle_shape(radius: float, aspect: float, loops: float, direction: int, start: float) -> Shape:
    def f(u: float):
        a = start + direction * 2 * math.pi * loops * u
        return radius * math.cos(a) * aspect, radius * math.sin(a)

    return f


def line_shape(dx: float, dy: float, bow: float) -> Shape:
    """Straight-ish movement (raise / lower / swipe) with a slight sideways bow."""
    length = math.hypot(dx, dy) or 1.0
    nx, ny = -dy / length, dx / length

    def f(u: float):
        e = 0.5 - 0.5 * math.cos(math.pi * u)  # ease in-out
        b = bow * math.sin(math.pi * u)
        return dx * (e - 0.5) + nx * b, dy * (e - 0.5) + ny * b

    return f


def shake_shape(cycles: float, amp: float) -> Shape:
    def f(u: float):
        return 0.0, amp * math.sin(2 * math.pi * cycles * u)

    return f


def random_walk_shape(rng: random.Random) -> Shape:
    """Smooth wandering made of a few random low-frequency sinusoids."""
    terms = [(rng.uniform(0.2, 0.5), rng.uniform(0.3, 1.6), rng.uniform(0, 6.3), rng.uniform(0.2, 0.5), rng.uniform(0.3, 1.6), rng.uniform(0, 6.3)) for _ in range(3)]

    def f(u: float):
        x = sum(ax * math.sin(2 * math.pi * fx * u + px) for ax, fx, px, _, _, _ in terms)
        y = sum(ay * math.sin(2 * math.pi * fy * u + py) for _, _, _, ay, fy, py in terms)
        return x, y

    return f


# ---- sampling ----------------------------------------------------------------------------------

def sample_shape(shape: Shape, n: int) -> list[tuple[float, float]]:
    """Dense, noise-free points (used for templates)."""
    return [shape(i / (n - 1)) for i in range(n)]


def sequence(
    shape: Shape,
    duration_ms: float,
    centre: tuple[float, float],
    rng: random.Random,
    hz: float = 15.0,
    noise: float = 0.02,
    rest_ms: float = 600.0,
    t0: float = 1000.0,
) -> list[Sample]:
    """A timed sequence like the backend receives: rest, movement, rest, with jitter."""
    step = 1000.0 / hz
    out: list[Sample] = []
    t = t0
    sx, sy = shape(0.0)
    ex, ey = shape(1.0)
    while t < t0 + rest_ms:
        out.append((t, centre[0] + sx + rng.gauss(0, noise), centre[1] + sy + rng.gauss(0, noise)))
        t += step
    start = t
    while t < start + duration_ms:
        x, y = shape((t - start) / duration_ms)
        out.append((t, centre[0] + x + rng.gauss(0, noise), centre[1] + y + rng.gauss(0, noise)))
        t += step
    end = t
    while t < end + rest_ms:
        out.append((t, centre[0] + ex + rng.gauss(0, noise), centre[1] + ey + rng.gauss(0, noise)))
        t += step
    return out


# ---- labelled generators -------------------------------------------------------------------------
# Each returns (shape, duration_ms, centre). `wide=True` widens the parameter ranges (validation).

def gen_wave(rng: random.Random, side: str, wide: bool = False):
    cycles = rng.uniform(1.5, 3.0) if wide else rng.uniform(1.5, 2.5)
    freq = rng.uniform(1.3, 2.8) if wide else rng.uniform(1.5, 2.5)
    amp = rng.uniform(0.25, 0.7) if wide else rng.uniform(0.3, 0.6)
    shape = wave_shape(cycles, amp, rng.uniform(0.0, 0.6), math.radians(rng.uniform(-20, 20) if wide else rng.uniform(-12, 12)))
    cx, cy = HAND_UP[side]
    return shape, 1000 * cycles / freq, (cx + rng.uniform(-0.2, 0.2), cy + rng.uniform(-0.2, 0.2))


def gen_circle(rng: random.Random, side: str, wide: bool = False):
    loops = rng.uniform(0.95, 1.4) if wide else rng.uniform(1.0, 1.25)
    period = rng.uniform(0.8, 1.8) if wide else rng.uniform(0.9, 1.5)
    shape = circle_shape(
        rng.uniform(0.25, 0.7) if wide else rng.uniform(0.3, 0.6),
        rng.uniform(0.7, 1.35) if wide else rng.uniform(0.8, 1.25),
        loops,
        rng.choice([-1, 1]),
        rng.uniform(0, 2 * math.pi),
    )
    cx, cy = HAND_UP[side]
    return shape, 1000 * loops * period, (cx + rng.uniform(-0.2, 0.2), cy + rng.uniform(-0.1, 0.3))


def gen_raise(rng: random.Random, side: str, wide: bool = False):
    (ux, uy), (dx_, dy_) = HAND_UP[side], HAND_DOWN[side]
    dx, dy = ux - dx_ + rng.uniform(-0.3, 0.3), uy - dy_
    lower = rng.random() < 0.5  # half of them lower the hand instead
    if lower:
        dx, dy = -dx, -dy
    shape = line_shape(dx, dy, rng.uniform(-0.25, 0.25))
    return shape, rng.uniform(500, 1000), ((ux + dx_) / 2, (uy + dy_) / 2)


def gen_swipe(rng: random.Random, side: str, wide: bool = False):
    """One-way horizontal or diagonal swipe (no back-and-forth): not a wave."""
    length = rng.uniform(0.9, 1.6) * rng.choice([-1, 1])
    slope = rng.uniform(-0.6, 0.6)
    shape = line_shape(length, length * slope, rng.uniform(-0.15, 0.15))
    cx, cy = HAND_UP[side]
    return shape, rng.uniform(350, 700), (cx * 0.6, cy)


def gen_shake(rng: random.Random, side: str, wide: bool = False):
    cycles = rng.uniform(1.5, 3.0)
    shape = shake_shape(cycles, rng.uniform(0.25, 0.5))
    cx, cy = HAND_UP[side]
    return shape, 1000 * cycles / rng.uniform(1.5, 2.5), (cx, cy)


def gen_random(rng: random.Random, side: str, wide: bool = False):
    cx, cy = HAND_UP[side]
    return random_walk_shape(rng), rng.uniform(1000, 2200), (cx * 0.7, cy + 0.6)


POSITIVE = {"wave": gen_wave, "circle": gen_circle}
NEGATIVE = {"raise_or_lower": gen_raise, "swipe": gen_swipe, "vertical_shake": gen_shake, "random_walk": gen_random}


# ---- body frames for WebSocket tests -------------------------------------------------------------

SHOULDER_MID = (0.5, 0.45)
SHOULDER_WIDTH = 0.2


def body_frame(points: dict[str, tuple[float, float]], vis: float = 0.95) -> list[list[float]]:
    """33 MediaPipe Pose landmarks in raw camera space with the given shoulder-normalised wrists."""
    mx, my = SHOULDER_MID
    w = SHOULDER_WIDTH
    body = [[mx, my - 0.2, 0.0, vis] for _ in range(33)]
    body[11] = [mx + w / 2, my, 0.0, vis]  # person's left shoulder (image right)
    body[12] = [mx - w / 2, my, 0.0, vis]
    for side, idx in (("left", 15), ("right", 16)):
        x, y = points.get(side, HAND_DOWN[side])
        body[idx] = [mx + x * w, my + y * w, 0.0, vis]
    for i in range(23, 33):
        body[i][3] = 0.2  # legs out of frame
    return body


def frames_for(samples: list[Sample], side: str) -> list[dict]:
    """Wire-format frames (as the browser sends them) for one moving wrist."""
    return [{"t": t, "body": body_frame({side: (x, y)}), "bodyFresh": True} for t, x, y in samples]
