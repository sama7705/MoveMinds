"""Wire format for /ws/gestures (protocol version 1).

Landmarks travel as compact number arrays, never camera images:
  hand: 21 points of [x, y, z]           (MediaPipe Hand Landmarker, raw un-mirrored camera space)
  body: 33 points of [x, y, z, visibility] (MediaPipe Pose Landmarker)
Coordinates are normalised to the camera frame (0..1) but may sit slightly outside it.
"""

from typing import Annotated, Literal, Union

from pydantic import BaseModel, ConfigDict, Field, TypeAdapter, field_validator

PROTOCOL_VERSION = 1
MAX_FRAMES_PER_MESSAGE = 30
HAND_POINTS = 21
BODY_POINTS = 33

SessionId = Annotated[str, Field(min_length=8, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")]
Coord = Annotated[float, Field(ge=-2.0, le=3.0)]
HandPoint = tuple[Coord, Coord, Coord]
BodyPoint = tuple[Coord, Coord, Coord, Annotated[float, Field(ge=0.0, le=1.0)]]
Scalar = Union[str, int, float, bool, None]


class Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class CompactFrame(Strict):
    """One analysed camera frame."""

    t: float = Field(ge=0, description="Client performance.now() in ms")
    hand: list[HandPoint] | None = None
    pose: Literal["point", "open", "closed", "unknown"] | None = None
    body: list[BodyPoint] | None = None
    bodyFresh: bool = False

    @field_validator("hand")
    @classmethod
    def _hand_len(cls, v: list | None):
        if v is not None and len(v) != HAND_POINTS:
            raise ValueError(f"hand must have {HAND_POINTS} points")
        return v

    @field_validator("body")
    @classmethod
    def _body_len(cls, v: list | None):
        if v is not None and len(v) != BODY_POINTS:
            raise ValueError(f"body must have {BODY_POINTS} points")
        return v


class HelloMessage(Strict):
    type: Literal["hello"]
    sessionId: SessionId
    protocol: int
    context: dict[str, Annotated[str, Field(max_length=64)]] = Field(default_factory=dict, max_length=8)


class FramesMessage(Strict):
    type: Literal["frames"]
    sessionId: SessionId
    seq: int = Field(ge=0)
    frames: list[CompactFrame] = Field(min_length=1, max_length=MAX_FRAMES_PER_MESSAGE)


class EventMessage(Strict):
    """App-level event (e.g. a question was shown or answered) for session context."""

    type: Literal["event"]
    sessionId: SessionId
    name: str = Field(pattern=r"^[a-z][a-z0-9_.]{0,39}$")
    t: float = Field(ge=0)
    data: dict[str, Scalar] = Field(default_factory=dict, max_length=16)


class PingMessage(Strict):
    type: Literal["ping"]
    t: float


ClientMessage = Annotated[
    Union[HelloMessage, FramesMessage, EventMessage, PingMessage],
    Field(discriminator="type"),
]
client_message = TypeAdapter(ClientMessage)
