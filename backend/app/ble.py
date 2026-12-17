"""Computer Bluetooth: BLE scanning on the machine running this server, using Bleak.

Lets the app discover devices without the browser's Web Bluetooth chooser (which needs a physical
click), so a scan can be started by a hand-hold. Scanning only *listens* for advertisements: it
does not pair or bypass any operating-system security. A device is "recognised" when its address
is seen advertising again. Devices that only talk once paired must be paired in the OS settings
first; devices that randomise their address (most phones) cannot be recognised reliably.
"""

import asyncio
from typing import Awaitable, Callable

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

router = APIRouter(prefix="/api/ble", tags=["bluetooth"])

ScanResult = list[dict]
Scanner = Callable[[float], Awaitable[ScanResult]]

ADDRESS = r"^[0-9A-Fa-f:-]{12,36}$"  # Windows/Linux MAC, or a macOS CoreBluetooth UUID
MAX_DEVICES = 20


async def bleak_scan(seconds: float) -> ScanResult:
    from bleak import BleakScanner  # imported lazily so the API starts without Bleak installed

    found = await BleakScanner.discover(timeout=seconds, return_adv=True)
    return [
        {"address": device.address, "name": adv.local_name or device.name or None, "rssi": adv.rssi}
        for device, adv in found.values()
    ]


# Replaced in tests; one scan at a time because the radio is shared.
state: dict = {"scanner": bleak_scan}
_lock = asyncio.Lock()


def bleak_installed() -> bool:
    try:
        import bleak  # noqa: F401
    except ImportError:
        return False
    return True


async def _scan(seconds: float) -> ScanResult:
    if state["scanner"] is bleak_scan and not bleak_installed():
        raise HTTPException(503, "Bleak is not installed on the MoveMind server (pip install bleak).")
    if _lock.locked():
        raise HTTPException(409, "A Bluetooth scan is already running.")
    async with _lock:
        try:
            devices = await state["scanner"](seconds)
        except HTTPException:
            raise
        except Exception as err:  # BleakError, OSError: adapter off or missing, OS permission
            raise HTTPException(503, f"Bluetooth is unavailable on this computer: {err}") from err
    devices.sort(key=lambda d: d.get("rssi") if d.get("rssi") is not None else -999, reverse=True)
    return devices


class ScanRequest(BaseModel):
    seconds: float = Field(5.0, ge=1.0, le=10.0)


class SeenRequest(BaseModel):
    address: str = Field(pattern=ADDRESS)
    seconds: float = Field(4.0, ge=1.0, le=10.0)


@router.get("/status")
async def status() -> dict:
    installed = state["scanner"] is not bleak_scan or bleak_installed()
    return {"available": installed, "backend": "bleak", "scanning": _lock.locked()}


@router.post("/scan")
async def scan(req: ScanRequest) -> dict:
    devices = await _scan(req.seconds)
    return {"devices": devices[:MAX_DEVICES]}


@router.post("/seen")
async def seen(req: SeenRequest) -> dict:
    """Is this device advertising nearby right now? Used to recognise a linked device."""
    devices = await _scan(req.seconds)
    match = next((d for d in devices if d["address"].upper() == req.address.upper()), None)
    return {"seen": match is not None, "rssi": match and match.get("rssi"), "name": match and match.get("name")}
