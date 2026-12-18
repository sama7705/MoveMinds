"""DollarPy movement classification: preprocessing, segmentation, templates, recognition,
rejection, duplicate suppression, and the live WebSocket path. All trajectories here are
SYNTHETIC (tools/synthetic_gestures.py)."""

import json
import math
import random

import dollarpy
import pytest
from fastapi.testclient import TestClient

from app.classifier import DollarPyClassifier, SessionWindow, Thresholds, load_thresholds, shared_matcher
from app.dollar import DollarMatcher, TemplateEntry, load_templates
from app.main import app
from app.realtime_schemas import CompactFrame
from app.trajectory import MovementSegmenter, horizontal_reversals, prepare, smooth, trim_still_ends, wrist_point
from tools.synthetic_gestures import (
    HAND_UP,
    body_frame,
    circle_shape,
    frames_for,
    gen_raise,
    gen_random,
    gen_swipe,
    line_shape,
    sequence,
    wave_shape,
)


def wave_seq(rng, side="right", t0=1000.0, cycles=2.0, amp=0.45, hz=15):
    return sequence(wave_shape(cycles, amp, 0.3, 0.0), 1000 * cycles / 2.0, HAND_UP[side], rng, hz=hz, t0=t0)


def circle_seq(rng, side="right", t0=1000.0, hz=15):
    return sequence(circle_shape(0.45, 1.0, 1.1, 1, 0.5), 1300, HAND_UP[side], rng, hz=hz, t0=t0)


def run(classifier: DollarPyClassifier, samples, side="right"):
    """Feeds wire-format frames through the classifier exactly as the WebSocket handler does."""
    frames = [CompactFrame(**f) for f in frames_for(samples, side)]
    window = SessionWindow()
    window.add(frames)
    events = classifier.classify(window, frames)
    return events, classifier.drain_reports()


# ---- preprocessing --------------------------------------------------------------------------------

def test_wrist_point_is_shoulder_normalised_and_distance_invariant():
    near = body_frame({"right": (-1.0, -0.8)})
    # Same pose, child twice as far away: everything is half the size around the same centre.
    far = [[0.5 + (p[0] - 0.5) / 2, 0.45 + (p[1] - 0.45) / 2, p[2], p[3]] for p in near]
    for body in (near, far):
        x, y = wrist_point(body, "right")
        assert x == pytest.approx(-1.0) and y == pytest.approx(-0.8)


def test_wrist_point_requires_visibility():
    body = body_frame({"right": (-1.0, -0.8)})
    body[16][3] = 0.3
    assert wrist_point(body, "right") is None
    body = body_frame({})
    body[11][3] = 0.1  # a shoulder missing: no reference frame
    assert wrist_point(body, "left") is None


def test_reversals_trim_and_smooth():
    back_and_forth = [(math.sin(i / 3), 0.0) for i in range(40)]
    assert horizontal_reversals(back_and_forth) >= 3
    assert horizontal_reversals([(i / 10, 0.0) for i in range(20)]) == 0  # one-way swipe
    still_then_move = [(0.0, 0.0)] * 6 + [(i / 5, 0.0) for i in range(1, 10)] + [(1.8, 0.0)] * 6
    trimmed = trim_still_ends(still_then_move)
    assert len(trimmed) < len(still_then_move) and trimmed[0][0] <= 0.2 and trimmed[-1][0] >= 1.6
    jitter = [(i / 10, (-1) ** i * 0.05) for i in range(20)]
    assert max(abs(y) for _, y in smooth(jitter)[1:-1]) < 0.02
    assert len(prepare(still_then_move)) >= 2


# ---- segmentation -------------------------------------------------------------------------------

def segments_of(samples, side="right"):
    seg = MovementSegmenter(side)
    out = [s for t, x, y in samples for s in seg.push(t, (x, y))]
    return out + seg.push(samples[-1][0] + 10_000, None)


def test_rest_move_rest_gives_one_segment_ending_at_rest():
    rng = random.Random(1)
    samples = wave_seq(rng)  # 600 ms rest, 1000 ms wave, 600 ms rest
    segs = segments_of(samples)
    assert len(segs) == 1
    assert segs[0].reason == "rest"
    assert 800 <= segs[0].duration_ms <= 1600


def test_jitter_alone_never_starts_a_movement():
    rng = random.Random(2)
    samples = [(1000 + i * 66.7, -1.0 + rng.gauss(0, 0.02), -0.8 + rng.gauss(0, 0.02)) for i in range(90)]
    assert segments_of(samples) == []


def test_long_continuous_movement_is_split_and_marked_continued():
    rng = random.Random(3)
    samples = sequence(wave_shape(10, 0.45, 0.3, 0), 5000, HAND_UP["right"], rng)
    segs = segments_of(samples)
    assert [s.reason for s in segs][:2] == ["split", "split"]
    assert segs[0].continued is False and all(s.continued for s in segs[1:])
    assert segs[-1].reason == "rest"


def test_losing_the_wrist_ends_the_movement():
    seg = MovementSegmenter("right")
    out = []
    for i in range(12):  # fast movement
        out += seg.push(1000 + i * 66, (-1.0 + 0.15 * i, -0.8))
    out += seg.push(1000 + 12 * 66, None)
    out += seg.push(1000 + 20 * 66, None)  # > lost_ms later
    assert [s.reason for s in out] == ["lost"]


# ---- templates ------------------------------------------------------------------------------------

def test_templates_file_has_provenance_and_expected_classes():
    templates, meta = load_templates()
    labels = {t.label for t in templates}
    assert {"wave", "circle", "line_h", "line_v"} <= labels
    assert all(t.source in ("synthetic", "recorded") for t in templates)
    assert "GENERATED" in meta["synthetic_note"]
    raw = json.loads((__import__("app.dollar", fromlist=["x"]).TEMPLATES_PATH).read_text())
    for t in raw["templates"]:
        if t["source"] == "synthetic":
            assert t["generator"].startswith("tools/synthetic_gestures.py")


def test_invalid_template_rejected(tmp_path):
    bad = tmp_path / "t.json"
    bad.write_text(json.dumps({"templates": [{"id": "x", "label": "wave", "source": "synthetic", "points": [[0, 0]]}]}))
    with pytest.raises(ValueError):
        load_templates(bad)


def test_matcher_uses_dollarpy_without_mutating_templates(monkeypatch):
    calls = []
    original = dollarpy.Recognizer.recognize

    def spy(self, points, n=32):
        calls.append(len(self.templates))
        return original(self, points, n)

    monkeypatch.setattr(dollarpy.Recognizer, "recognize", spy)
    matcher = shared_matcher()
    before = {label: [len(e.points) for e in entries] for label, entries in matcher.by_label.items()}
    pts = prepare([p[1:] for p in wave_seq(random.Random(4))])
    first = matcher.match(pts)
    second = matcher.match(pts)
    assert calls, "DollarPy Recognizer.recognize was not called"
    assert first.scores == second.scores  # DollarPy's in-place resampling did not leak between calls
    assert before == {label: [len(e.points) for e in entries] for label, entries in matcher.by_label.items()}


def test_matcher_handles_negative_coordinates_and_degenerate_input():
    m = DollarMatcher([TemplateEntry("a", "line", "synthetic", ((0, 0), (1, 0))), TemplateEntry("b", "v", "synthetic", ((0, 0), (0, 1)))])
    shifted = m.match([(-5.0, -5.0), (-4.0, -5.0)])  # all-negative: DollarPy's _scale would break
    assert shifted.label == "line" and shifted.score > 0.9
    assert m.match([(1.0, 1.0)] * 5).label is None
    assert m.match([(1.0, 1.0)]).label is None


# ---- classification ---------------------------------------------------------------------------------

@pytest.mark.parametrize("side", ["left", "right"])
def test_wave_is_recognised_per_hand(side):
    events, reports = run(DollarPyClassifier(), wave_seq(random.Random(5), side), side)
    assert [e.name for e in events] == [f"wave_{side}"]
    ev = events[0]
    th = load_thresholds()
    assert ev.classifier == "dollarpy" and ev.score >= th.min_score
    assert ev.details["side"] == side and ev.details["templateClass"] == "wave"
    assert ev.details["distance"] == pytest.approx(2 - 2 * ev.score, abs=1e-3)
    assert reports[0]["result"] == "recognized" and reports[0]["reversals"] >= 2


def test_circle_is_recognised():
    events, reports = run(DollarPyClassifier(), circle_seq(random.Random(6)))
    assert [e.name for e in events] == ["circle"]
    assert reports[0]["label"] == "circle"


def test_raising_or_lowering_the_arm_is_never_a_swipe():
    """A vertical line from/to the resting arm is how every movement starts and ends."""
    rng = random.Random(7)
    for _ in range(5):
        shape, dur, centre = gen_raise(rng, "right")
        events, reports = run(DollarPyClassifier(), sequence(shape, dur, centre, rng))
        assert events == []
        assert all(r["result"] in ("rejected", "ignored") for r in reports)
        assert any(r["reason"] in ("arm_raised_from_rest", "arm_lowered_to_rest") for r in reports)


@pytest.mark.parametrize(
    "dx, dy, start, expected",
    [
        (-1.4, 0.1, (-0.4, 0.2), "swipe_right"),  # raw x decreasing = the child's right (mirrored view)
        (1.4, -0.1, (-0.4, 0.2), "swipe_left"),
        (0.1, -1.4, (-0.6, -0.3), "swipe_up"),
        (0.1, 1.3, (-0.6, -0.4), "swipe_down"),
    ],
)
def test_swipes_get_their_direction_from_the_ordered_path(dx, dy, start, expected):
    rng = random.Random(8)
    events, reports = run(DollarPyClassifier(), sequence(line_shape(dx, dy, 0.05), 500, start, rng))
    assert [e.name for e in events] == [expected]
    ev = events[0]
    assert ev.details["templateClass"] == ("line_v" if expected in ("swipe_up", "swipe_down") else "line_h")
    assert ev.details["technique"] == "skeleton" and "direction" in ev.details


def test_dollarpy_alone_cannot_tell_left_from_right():
    """$P point clouds ignore order: a stroke and its reverse score the same, so direction needs the path."""
    from app.classifier import shared_matcher

    pts = [(x / 10, 0.02 * (x % 3)) for x in range(15)]
    a, b = shared_matcher().match(pts), shared_matcher().match(list(reversed(pts)))
    assert a.label == b.label and abs(a.score - b.score) < 1e-6


def test_random_trajectories_are_mostly_rejected():
    rng = random.Random(9)
    accepted = 0
    for _ in range(15):
        shape, dur, centre = gen_random(rng, "right")
        events, _ = run(DollarPyClassifier(), sequence(shape, dur, centre, rng))
        accepted += bool(events)
    assert accepted <= 1  # calibrated false-accept target on synthetic data is ~2%


def test_low_scores_are_rejected_not_reported_as_gestures():
    strict = DollarPyClassifier(thresholds=Thresholds(min_score=0.99))
    events, reports = run(strict, wave_seq(random.Random(10)))
    assert events == [] and reports[0]["reason"] == "low_score" and reports[0]["score"] < 0.99


# ---- duplicate suppression -------------------------------------------------------------------------

def test_continuous_waving_reports_one_gesture():
    rng = random.Random(11)
    samples = sequence(wave_shape(12, 0.45, 0.3, 0), 6000, HAND_UP["right"], rng)  # 6 s nonstop
    events, reports = run(DollarPyClassifier(), samples)
    assert [e.name for e in events] == ["wave_right"]
    assert any(r["result"] == "suppressed" and r["reason"] == "same_continuous_movement" for r in reports)


def test_repeat_within_refractory_is_suppressed_but_later_repeat_counts():
    clf = DollarPyClassifier()
    rng = random.Random(12)
    first = wave_seq(rng, t0=1000)
    soon = wave_seq(rng, t0=first[-1][0] + 70)  # starts right after the first one rested
    later = wave_seq(rng, t0=soon[-1][0] + 3000)
    events, reports = run(clf, first + soon + later)
    assert [e.name for e in events] == ["wave_right", "wave_right"]
    assert [r["reason"] for r in reports if r["result"] == "suppressed"] == ["refractory"]


def test_hands_are_independent():
    rng = random.Random(13)
    left = wave_seq(rng, "left")
    right_frames = frames_for(wave_seq(rng, "right"), "right")
    # Both wrists move in the same frames: merge the two bodies.
    frames = []
    for (t, x, y), fr in zip(left, right_frames):
        fr["body"][15] = body_frame({"left": (x, y)})[15]
        frames.append(CompactFrame(**fr))
    clf = DollarPyClassifier()
    events = clf.classify(SessionWindow(), frames)
    assert sorted(e.name for e in events) == ["wave_left", "wave_right"]


# ---- live WebSocket ------------------------------------------------------------------------------

def collect(ws, frames, sid, seq0=0):
    """Sends frames in batches of 30, then a ping, and returns every message until the pong."""
    for i in range(0, len(frames), 30):
        ws.send_json({"type": "frames", "sessionId": sid, "seq": seq0 + i // 30, "frames": frames[i : i + 30]})
    ws.send_json({"type": "ping", "t": 1})
    msgs = []
    while True:
        m = ws.receive_json()
        if m["type"] == "pong":
            return msgs
        msgs.append(m)


def hello(ws, sid):
    ws.send_json({"type": "hello", "sessionId": sid, "protocol": 1})
    return ws.receive_json()


def test_websocket_wave_and_circle_reach_the_client_as_dollarpy_events():
    client = TestClient(app)
    sid = "dollar-session-01"
    with client.websocket_connect("/ws/gestures") as ws:
        welcome = hello(ws, sid)
        assert {"name": "dollarpy", "implemented": True} in welcome["classifiers"]
        rng = random.Random(14)
        wave = wave_seq(rng, "right")
        circle = circle_seq(rng, "right", t0=wave[-1][0] + 2000)
        msgs = collect(ws, frames_for(wave + circle, "right"), sid)
    gestures = [m for m in msgs if m["type"] == "gesture" and m["classifier"] == "dollarpy"]
    assert [g["name"] for g in gestures] == ["wave_right", "circle"]
    for g in gestures:
        assert g["sessionId"] == sid and 0 < g["score"] <= 1 and "distance" in g["details"]
    movements = [m for m in msgs if m["type"] == "movement"]
    # The jump from the wave's end to the circle's start is a tiny movement of its own ("ignored").
    assert [m["result"] for m in movements if m["result"] != "ignored"] == ["recognized", "recognized"]
    assert all(m["durationMs"] > 0 and m["sessionId"] == sid for m in movements)


def test_websocket_unknown_movement_is_reported_as_rejected_without_a_gesture():
    client = TestClient(app)
    sid = "dollar-session-02"
    rng = random.Random(15)
    shape, dur, centre = gen_raise(rng, "right")
    with client.websocket_connect("/ws/gestures") as ws:
        hello(ws, sid)
        msgs = collect(ws, frames_for(sequence(shape, dur, centre, rng), "right"), sid)
    assert not [m for m in msgs if m["type"] == "gesture" and m["classifier"] == "dollarpy"]
    assert [m["result"] for m in msgs if m["type"] == "movement"] == ["rejected"]


def test_websocket_sessions_are_isolated():
    client = TestClient(app)
    rng = random.Random(16)
    with client.websocket_connect("/ws/gestures") as a, client.websocket_connect("/ws/gestures") as b:
        hello(a, "dollar-session-aa")
        hello(b, "dollar-session-bb")
        wave = frames_for(wave_seq(rng, "right"), "right")
        still = frames_for([(t, -0.6, 1.6) for t, _, _ in wave_seq(rng, "right")], "right")
        got_a = collect(a, wave, "dollar-session-aa")
        got_b = collect(b, still, "dollar-session-bb")
    assert [m["name"] for m in got_a if m["type"] == "gesture" and m["classifier"] == "dollarpy"] == ["wave_right"]
    assert [m for m in got_b if m["type"] in ("gesture", "movement")] == []


def test_recording_take_folder_is_sanitised():
    from pathlib import Path

    from app.recording import take_folder

    assert take_folder("real1/wave_right") == Path("real1", "wave_right")
    assert take_folder("negative") == Path("negative")
    for bad in ("../evil", "a/b/c", "/abs", "", None, "x y"):
        assert take_folder(bad) == Path()


def test_bringing_the_hand_back_after_a_swipe_is_not_a_second_command():
    rng = random.Random(21)
    there = sequence(line_shape(-1.4, 0.0, 0.05), 500, (-0.4, 0.2), rng, t0=1000)
    back = sequence(line_shape(1.4, 0.0, 0.05), 500, (-0.4, 0.2), rng, t0=there[-1][0] + 40)
    events, reports = run(DollarPyClassifier(), there + back)
    assert [e.name for e in events] == ["swipe_right"]
    assert any(r["reason"] == "return_stroke" for r in reports)
