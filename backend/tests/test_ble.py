"""Computer Bluetooth endpoints with a fake scanner (no radio used; real BLE is not exercised here)."""

import asyncio

import pytest
from fastapi.testclient import TestClient

from app import ble
from app.main import app

DEVICES = [
    {"address": "AA:BB:CC:DD:EE:01", "name": "Band", "rssi": -70},
    {"address": "AA:BB:CC:DD:EE:02", "name": None, "rssi": -40},
]


@pytest.fixture
def fake(monkeypatch):
    calls = []

    async def scanner(seconds):
        calls.append(seconds)
        return [dict(d) for d in DEVICES]

    monkeypatch.setitem(ble.state, "scanner", scanner)
    return calls


def test_scan_lists_devices_strongest_first(fake):
    res = TestClient(app).post("/api/ble/scan", json={"seconds": 2})
    assert res.status_code == 200
    assert [d["address"] for d in res.json()["devices"]] == ["AA:BB:CC:DD:EE:02", "AA:BB:CC:DD:EE:01"]
    assert fake == [2]


def test_seen_recognises_an_advertising_address(fake):
    c = TestClient(app)
    assert c.post("/api/ble/seen", json={"address": "aa:bb:cc:dd:ee:01"}).json() == {"seen": True, "rssi": -70, "name": "Band"}
    assert c.post("/api/ble/seen", json={"address": "AA:BB:CC:DD:EE:99"}).json()["seen"] is False


def test_validation_and_adapter_errors(monkeypatch):
    c = TestClient(app)
    assert c.post("/api/ble/scan", json={"seconds": 60}).status_code == 422
    assert c.post("/api/ble/seen", json={"address": "../etc"}).status_code == 422

    async def broken(seconds):
        raise OSError("adapter is turned off")

    monkeypatch.setitem(ble.state, "scanner", broken)
    res = c.post("/api/ble/scan", json={})
    assert res.status_code == 503 and "turned off" in res.json()["detail"]


def test_only_one_scan_at_a_time(monkeypatch):
    async def slow(seconds):
        await asyncio.sleep(0.2)
        return []

    monkeypatch.setitem(ble.state, "scanner", slow)

    async def both():
        return await asyncio.gather(ble.scan(ble.ScanRequest(seconds=1)), ble.scan(ble.ScanRequest(seconds=1)), return_exceptions=True)

    results = asyncio.run(both())
    assert sum(isinstance(r, ble.HTTPException) and r.status_code == 409 for r in results) == 1
