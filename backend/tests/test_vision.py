"""Object technique: locking, tracking loss, stationary objects and DollarPy gestures.

Most tests feed SCRIPTED detections (a box moved along a known path) into ObjectSession.update, so the
tracking and recognition logic is tested without a camera. `test_real_yolo_*` runs the real YOLO11n
model on a real photo (Ultralytics' bundled bus.jpg) that is shifted across a canvas: real detections
and real tracker IDs, but the motion is produced by the test, not by a person.
"""

import base64
import math
import os
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from app.main import app
from app.vision import MODEL_PATH, ObjectSession


def box_at(cx, cy, size=0.12, conf=0.8, tid=1, label="sports ball"):
    return {"id": tid, "label": label, "conf": conf, "box": [cx - size / 2, cy - size / 2, cx + size / 2, cy + size / 2]}


def drive(session, path, t0=1000.0, hz=8, extra=lambda i: [], aspect=4 / 3, rest=6):
    """Rest, move along `path` (list of (cx, cy) in 0..1 image coords), rest. Returns gestures, reports, states."""
    gestures, reports, states = [], [], []
    frames = [path[0]] * rest + list(path) + [path[-1]] * rest
    for i, (cx, cy) in enumerate(frames):
        state, g, r = session.update([box_at(cx, cy)] + extra(i), t0 + i * 1000 / hz, aspect)
        gestures += g
        reports += r
        states.append(state)
    return gestures, reports, states


def line(x0, y0, x1, y1, n=6):
    return [(x0 + (x1 - x0) * k / (n - 1), y0 + (y1 - y0) * k / (n - 1)) for k in range(n)]


@pytest.mark.parametrize(
    "path, expected",
    [
        (line(0.75, 0.5, 0.25, 0.52), "swipe_right"),  # raw image x decreasing = the child's right (mirrored view)
        (line(0.25, 0.5, 0.75, 0.48), "swipe_left"),
        (line(0.5, 0.8, 0.52, 0.2), "swipe_up"),
        (line(0.5, 0.2, 0.49, 0.8), "swipe_down"),
    ],
)
def test_object_swipes_use_dollarpy_and_the_ordered_path(path, expected):
    gestures, reports, _ = drive(ObjectSession(), path)
    assert [g["name"] for g in gestures] == [expected]
    g = gestures[0]
    assert g["classifier"] == "dollarpy" and g["details"]["technique"] == "object" and g["details"]["trackId"] == 1
    assert g["details"]["templateClass"] in ("line_h", "line_v", "wave")
    assert [r["result"] for r in reports] == ["recognized"]


def test_object_circle():
    path = [(0.5 + 0.22 * math.cos(a) * 0.75, 0.5 + 0.22 * math.sin(a)) for a in [k * 2 * math.pi / 14 for k in range(16)]]
    gestures, _, _ = drive(ObjectSession(), path)
    assert [g["name"] for g in gestures] == ["circle"]


def test_stationary_object_never_makes_a_gesture():
    gestures, reports, states = drive(ObjectSession(), [(0.5, 0.5)] * 30)
    assert gestures == [] and reports == []
    assert states[-1]["status"] == "tracking" and states[-1]["lockedId"] == 1


def test_locks_the_most_confident_object_and_ignores_the_other():
    other = lambda i: [box_at(0.2, 0.2, conf=0.5, tid=2, label="cup")]  # stays still, less confident
    gestures, _, states = drive(ObjectSession(), line(0.75, 0.5, 0.25, 0.5), extra=other)
    assert states[0]["lockedId"] == 1 and len(states[0]["objects"]) == 2
    assert [g["name"] for g in gestures] == ["swipe_right"]


def test_low_confidence_object_is_not_locked():
    s = ObjectSession()
    state, _, _ = s.update([box_at(0.5, 0.5, conf=0.3)], 0, 4 / 3)
    assert state["lockedId"] is None and state["status"] == "searching"


def test_tracking_loss_keeps_the_lock_briefly_then_releases_it():
    s = ObjectSession()
    s.update([box_at(0.5, 0.5)], 0, 4 / 3)
    assert s.update([], 300, 4 / 3)[0]["status"] == "lost"
    assert s.update([], 300, 4 / 3)[0]["lockedId"] == 1
    state, _, _ = s.update([], 1300, 4 / 3)
    assert state["lockedId"] is None and state["status"] == "searching"


def test_tiny_jitter_and_back_and_forth_shaking_do_not_trigger_actions():
    jitter = [(0.5 + 0.004 * ((-1) ** k), 0.5) for k in range(20)]
    assert drive(ObjectSession(), jitter)[0] == []
    shake = [(0.5 + 0.2 * math.sin(k * 1.3), 0.5) for k in range(18)]
    names = [g["name"] for g in drive(ObjectSession(), shake)[0]]
    assert not any(n.startswith("swipe") for n in names)  # a shake is a wave, never a swipe


def test_bringing_the_object_back_is_not_a_second_command():
    s = ObjectSession()
    there, _, _ = drive(s, line(0.75, 0.5, 0.25, 0.5), t0=0, rest=5)
    back, reports, _ = drive(s, line(0.25, 0.5, 0.75, 0.5), t0=1375, rest=5)
    assert [g["name"] for g in there] == ["swipe_right"]
    assert back == [] and any(r["reason"] == "return_stroke" for r in reports)
    # after a pause the opposite direction is a real command again
    later, _, _ = drive(s, line(0.75, 0.5, 0.25, 0.5), t0=5000, rest=5)
    assert [g["name"] for g in later] == ["swipe_right"]


def test_repeat_within_refractory_is_suppressed():
    s = ObjectSession()
    first, _, _ = drive(s, line(0.5, 0.8, 0.5, 0.2), t0=0, rest=5)  # up
    s.update([], 1400, 4 / 3)  # object hidden and shown again lower down (no return stroke)
    again, reports, _ = drive(s, line(0.5, 0.8, 0.5, 0.2), t0=1500, rest=5)
    assert [g["name"] for g in first] == ["swipe_up"]
    assert again == [] and any(r["reason"] == "refractory" for r in reports)


def test_vision_status_endpoint():
    body = TestClient(app).get("/api/vision/status").json()
    assert "available" in body


needs_yolo = pytest.mark.skipif(not MODEL_PATH.exists() or os.environ.get("MOVEMIND_SKIP_YOLO"), reason="YOLO model not downloaded")


@needs_yolo
def test_real_yolo_tracks_a_real_photo_moved_across_the_frame():
    """Real YOLO11n detections + the centroid tracker on a real image; the motion is produced by shifting the photo."""
    cv2 = pytest.importorskip("cv2")
    import numpy as np
    import ultralytics

    photo = cv2.imread(str(Path(ultralytics.__file__).parent / "assets" / "bus.jpg"))
    person = cv2.resize(photo[230:900, 40:260], (70, 210))  # the man on the left of bus.jpg
    session = ObjectSession()
    session.class_ids = None
    session.model = __import__("app.vision", fromlist=["x"]).load_model()
    session.class_ids = [0]  # COCO "person": the photo has no ball, so the test tracks a person
    gestures, ids, t = [], set(), 0.0
    xs = [520] * 4 + [520 - 55 * k for k in range(8)] + [135] * 6
    for x in xs:
        canvas = np.full((480, 640, 3), 235, np.uint8)
        canvas[140:350, x:x + 70] = person
        ok, jpeg = cv2.imencode(".jpg", canvas)
        state, g, _ = session.process_jpeg(base64.b64encode(jpeg.tobytes()).decode(), t)
        gestures += g
        ids |= {o["id"] for o in state["objects"]}
        t += 125
    assert state["objects"] and state["objects"][0]["label"] == "person" and state["lockedId"] is not None
    assert len(ids - {None}) == 1  # one persistent track ID across the whole movement
    assert [g["name"] for g in gestures] == ["swipe_right"]  # moved toward raw-image left = child's right


@needs_yolo
def test_vision_websocket_round_trip():
    cv2 = pytest.importorskip("cv2")
    import numpy as np

    ok, jpeg = cv2.imencode(".jpg", np.full((240, 320, 3), 200, np.uint8))
    with TestClient(app).websocket_connect("/ws/vision") as ws:
        ws.send_json({"type": "hello", "sessionId": "vision-test-1"})
        assert ws.receive_json()["type"] == "welcome"
        ws.send_json({"type": "frame", "t": 0, "jpeg": base64.b64encode(jpeg.tobytes()).decode()})
        msg = ws.receive_json()
        assert msg["type"] == "detections" and msg["objects"] == [] and msg["status"] == "searching"
        ws.send_json({"type": "frame", "t": 1, "jpeg": "bm90IGEganBlZw=="})
        assert ws.receive_json()["code"] == "bad_frame"


def test_centroid_tracker_keeps_the_id_through_a_fast_move_and_separates_objects():
    from app.vision import CentroidTracker

    tr = CentroidTracker()
    a, b = box_at(0.7, 0.5, tid=None), box_at(0.2, 0.2, tid=None, label="cup")
    tr.assign([a, b], 0, 4 / 3)
    ids = (a["id"], b["id"])
    for k, x in enumerate([0.6, 0.48, 0.36, 0.25]):  # jumps larger than the box: no overlap between frames
        a2, b2 = box_at(x, 0.5, tid=None), box_at(0.2, 0.2, tid=None, label="cup")
        tr.assign([a2, b2], 125 * (k + 1), 4 / 3)
        assert (a2["id"], b2["id"]) == ids
    c = box_at(0.7, 0.8, tid=None)
    tr.assign([c], 3000, 4 / 3)  # long after: old tracks expired, new ID
    assert c["id"] not in ids
