"""Calibrage de gouts : quelques contenus a noter (j'aime / bof / pas pour moi) apres l'inscription."""
import hashlib
from typing import Literal

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, Field
from sqlalchemy import delete, func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import Content, Interaction, User
from ..schemas import ContentOut
from .contents import content_query, to_out

router = APIRouter(prefix="/calibration", tags=["calibration"])
VALUE = {"like": 1, "meh": 0, "dislike": -1}


class Answer(BaseModel):
    content_id: int
    answer: Literal["like", "meh", "dislike"]


class CalibrationIn(BaseModel):
    answers: list[Answer] = Field(min_length=1, max_length=40)


class CalibrationOut(BaseModel):
    done: bool
    items: list[ContentOut]


def stable_random(user_id: int, content_id: int) -> float:
    digest = hashlib.md5(f"{user_id}:{content_id}".encode()).hexdigest()
    return int(digest[:8], 16) / 0xFFFFFFFF


def pick_contents(db: Session, user: User, count: int) -> list[int]:
    """Un echantillon varie : un contenu par sport a tour de role, les sports preferes d'abord."""
    interacted = set(db.scalars(select(Interaction.content_id).where(Interaction.user_id == user.id)))
    popularity = dict(db.execute(
        select(Interaction.content_id, func.count(func.distinct(Interaction.user_id)))
        .group_by(Interaction.content_id)).all())
    top = max(popularity.values(), default=1)
    preferred = {s.lower() for s in (user.preferred_sports or [])}

    def score(c: Content) -> float:
        s = 0.5 * popularity.get(c.id, 0) / top + 0.5 * stable_random(user.id, c.id)
        if c.sport.lower() in preferred:
            s += 0.4
        if user.level and c.level == user.level:
            s += 0.2
        return s + (0.1 if c.type in ("video", "program") else 0.0)

    by_sport: dict[str, list[tuple[float, int]]] = {}
    for c in db.scalars(select(Content).where(Content.is_published.is_(True))):
        if c.id not in interacted:
            by_sport.setdefault(c.sport, []).append((score(c), c.id))
    for items in by_sport.values():
        items.sort(reverse=True)
    sports = sorted(by_sport, key=lambda s: by_sport[s][0][0], reverse=True)

    chosen: list[int] = []
    rank = 0
    while len(chosen) < count and any(rank < len(by_sport[s]) for s in sports):
        for sport in sports:
            if rank < len(by_sport[sport]) and len(chosen) < count:
                chosen.append(by_sport[sport][rank][1])
        rank += 1
    return chosen


@router.get("", response_model=CalibrationOut)
def get_calibration(count: int = Query(10, ge=3, le=20), user: User = Depends(get_current_user),
                    db: Session = Depends(get_db)):
    done = (db.scalar(select(func.count()).select_from(Interaction).where(
        Interaction.user_id == user.id, Interaction.type == "calibration")) or 0) > 0
    ids = pick_contents(db, user, count)
    rows = db.execute(content_query().where(Content.id.in_(ids))).all() if ids else []
    by_id = {c.id: to_out(c, a, n) for c, a, n in rows}
    return CalibrationOut(done=done, items=[by_id[i] for i in ids if i in by_id])


@router.post("")
def save_calibration(body: CalibrationIn, user: User = Depends(get_current_user),
                     db: Session = Depends(get_db)):
    answers = {a.content_id: a.answer for a in body.answers}          # derniere reponse gagne
    valid = set(db.scalars(select(Content.id).where(Content.id.in_(answers), Content.is_published.is_(True))))
    db.execute(delete(Interaction).where(
        Interaction.user_id == user.id, Interaction.type == "calibration",
        Interaction.content_id.in_(valid)))
    for content_id in valid:
        db.add(Interaction(user_id=user.id, content_id=content_id, type="calibration",
                           value=VALUE[answers[content_id]]))
    db.commit()
    return {"saved": len(valid)}