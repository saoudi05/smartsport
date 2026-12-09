"""Collecte des evenements de lecture (play, pause, seek, heartbeat ...)."""
import json
from datetime import datetime
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import Content, Event, User

router = APIRouter(tags=["events"])

EventType = Literal["play", "playing", "pause", "seek", "rate_change", "heartbeat",
                    "waiting", "visibility_change", "ended"]


class EventIn(BaseModel):
    schema_version: int = 1
    event_id: str = Field(min_length=8, max_length=36)
    session_id: str = Field(min_length=8, max_length=36)
    sequence: int = Field(ge=0)
    content_id: int
    event_type: EventType
    occurred_at: datetime
    position_seconds: float = Field(ge=0, le=86400)
    payload: dict = {}


class BatchIn(BaseModel):
    events: list[EventIn] = Field(max_length=100)


def invalid_reason(e: EventIn) -> str | None:
    if len(json.dumps(e.payload)) > 2000:
        return "payload_too_large"
    if e.event_type in ("heartbeat", "seek"):
        a, b = e.payload.get("from_seconds"), e.payload.get("to_seconds")
        if not all(isinstance(x, (int, float)) and 0 <= x <= 86400 for x in (a, b)):
            return "invalid_range"
        if e.event_type == "heartbeat" and not (0 <= b - a <= 60):
            return "invalid_interval"
    return None


def ingest_events(db: Session, user_id: int, events: list[EventIn]) -> list[dict]:
    """Insere les evenements (idempotent sur event_id) et retourne le statut de chacun."""
    ids = [e.event_id for e in events]
    existing = set(db.scalars(select(Event.event_id).where(Event.event_id.in_(ids))))
    known = set(db.scalars(select(Content.id).where(Content.id.in_({e.content_id for e in events}))))
    results, in_batch = [], set()
    for e in events:
        if e.event_id in existing or e.event_id in in_batch:
            status = "duplicate"
        elif e.content_id not in known:
            status = "rejected"
        elif invalid_reason(e):
            status = "rejected"
        else:
            db.add(Event(event_id=e.event_id, user_id=user_id, content_id=e.content_id,
                         session_id=e.session_id, sequence=e.sequence, event_type=e.event_type,
                         position_seconds=e.position_seconds, payload=e.payload,
                         occurred_at=e.occurred_at))
            in_batch.add(e.event_id)
            status = "accepted"
        results.append({"event_id": e.event_id, "status": status})
    db.commit()
    return results


@router.post("/events/batch")
def batch(body: BatchIn, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {"results": ingest_events(db, user.id, body.events)}