"""Import d'interactions / evenements depuis un fichier JSON (admin)."""
import secrets
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import require_admin
from ..models import Content, Favorite, Interaction, Rating, User, VideoProgress
from ..security import hash_password
from .events import EventIn, ingest_events

router = APIRouter(prefix="/admin/import", tags=["admin-import"], dependencies=[Depends(require_admin)])


class ImportInteraction(BaseModel):
    user_email: str = Field(min_length=3, max_length=255)
    content_id: int
    type: Literal["click", "view", "complete", "favorite", "rating", "calibration"]
    value: float = 0            # note 1-5 pour rating ; -1 / 0 / 1 pour calibration
    watch_percent: float = Field(default=0, ge=0, le=100)
    created_at: datetime | None = None


class ImportEvent(EventIn):
    user_email: str = Field(min_length=3, max_length=255)


class ImportBody(BaseModel):
    interactions: list[ImportInteraction] = Field(default=[], max_length=50000)
    events: list[ImportEvent] = Field(default=[], max_length=50000)


def aware(dt: datetime | None) -> datetime:
    dt = dt or datetime.now(timezone.utc)
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


@router.post("/interactions")
def import_interactions(body: ImportBody, db: Session = Depends(get_db)):
    emails = {i.user_email.lower() for i in body.interactions} | {e.user_email.lower() for e in body.events}
    users = {u.email: u for u in db.scalars(select(User).where(User.email.in_(emails)))}
    created_users = 0
    for email in sorted(emails - set(users)):
        user = User(email=email, password_hash=hash_password(secrets.token_urlsafe(16)),
                    name=email.split("@")[0], role="user")
        db.add(user)
        users[email] = user
        created_users += 1
    db.flush()

    content_ids = set(db.scalars(select(Content.id)))
    existing = {(u, c, t, d) for u, c, t, d in db.execute(
        select(Interaction.user_id, Interaction.content_id, Interaction.type, Interaction.created_at)
        .where(Interaction.user_id.in_([u.id for u in users.values()]))).all()}
    existing = {(u, c, t, aware(d)) for u, c, t, d in existing}

    added, skipped = 0, []
    for n, item in enumerate(body.interactions):
        user = users[item.user_email.lower()]
        when = aware(item.created_at)
        if item.content_id not in content_ids:
            skipped.append({"index": n, "reason": "content_not_found"})
            continue
        if item.type == "rating" and not (1 <= item.value <= 5):
            skipped.append({"index": n, "reason": "rating_must_be_1_to_5"})
            continue
        if item.type == "calibration" and item.value not in (-1, 0, 1):
            skipped.append({"index": n, "reason": "calibration_must_be_-1_0_or_1"})
            continue
        if item.created_at and (user.id, item.content_id, item.type, when) in existing:
            skipped.append({"index": n, "reason": "duplicate"})
            continue
        db.add(Interaction(user_id=user.id, content_id=item.content_id, type=item.type,
                           value=item.value, watch_percent=item.watch_percent, created_at=when))
        existing.add((user.id, item.content_id, item.type, when))
        if item.type == "favorite" and db.get(Favorite, (user.id, item.content_id)) is None:
            db.add(Favorite(user_id=user.id, content_id=item.content_id, created_at=when))
        if item.type == "rating":
            row = db.get(Rating, (user.id, item.content_id))
            if row is None:
                db.add(Rating(user_id=user.id, content_id=item.content_id, stars=int(round(item.value)),
                              created_at=when))
            else:
                row.stars = int(round(item.value))
        if item.watch_percent > 0:
            prog = db.get(VideoProgress, (user.id, item.content_id))
            if prog is None:
                db.add(VideoProgress(user_id=user.id, content_id=item.content_id, percent=item.watch_percent))
            elif item.watch_percent > prog.percent:
                prog.percent = item.watch_percent
        added += 1
        db.flush()

    events_added = events_skipped = 0
    for email in {e.user_email.lower() for e in body.events}:
        mine = [e for e in body.events if e.user_email.lower() == email]
        for r in ingest_events(db, users[email].id, [EventIn(**e.model_dump(exclude={"user_email"})) for e in mine]):
            if r["status"] == "accepted":
                events_added += 1
            else:
                events_skipped += 1
    db.commit()
    return {"created_users": created_users, "interactions_added": added, "events_added": events_added,
            "events_skipped": events_skipped, "skipped": skipped[:50], "skipped_total": len(skipped)}