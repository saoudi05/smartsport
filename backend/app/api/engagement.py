"""Interactions, progression video, favoris et notes."""
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..deps import get_current_user
from ..models import Content, Favorite, Interaction, Rating, User, VideoProgress
from ..schemas import (ContentOut, ContinueOut, InteractionIn, ProgressIn,
                       ProgressOut, RatingIn)
from .contents import content_query, to_out

router = APIRouter(tags=["engagement"])


def get_content_or_404(db: Session, content_id: int) -> Content:
    content = db.get(Content, content_id)
    if content is None or not content.is_published:
        raise HTTPException(404, "Content not found")
    return content


def record(db: Session, user_id: int, content_id: int, type: str,
           value: float = 0.0, watch_percent: float = 0.0, once: bool = False) -> None:
    if once:
        exists = db.scalar(select(Interaction.id).where(
            Interaction.user_id == user_id, Interaction.content_id == content_id,
            Interaction.type == type).limit(1))
        if exists:
            return
    db.add(Interaction(user_id=user_id, content_id=content_id, type=type,
                       value=value, watch_percent=watch_percent))


# ---------- interactions ----------
@router.post("/interactions", status_code=status.HTTP_201_CREATED)
def add_interaction(body: InteractionIn, user: User = Depends(get_current_user),
                    db: Session = Depends(get_db)):
    get_content_or_404(db, body.content_id)
    record(db, user.id, body.content_id, body.type, watch_percent=body.watch_percent)
    db.commit()
    return {"ok": True}


# ---------- progression ----------
@router.get("/progress/continue-watching", response_model=list[ContinueOut])
def continue_watching(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    progress = db.scalars(
        select(VideoProgress)
        .where(VideoProgress.user_id == user.id, VideoProgress.percent < 90)
        .order_by(VideoProgress.updated_at.desc()).limit(10)
    ).all()
    if not progress:
        return []
    rows = db.execute(content_query().where(
        Content.id.in_([p.content_id for p in progress]), Content.is_published.is_(True))).all()
    by_id = {c.id: to_out(c, a, n) for c, a, n in rows}
    return [ContinueOut(content=by_id[p.content_id], last_position_sec=p.last_position_sec,
                        percent=p.percent) for p in progress if p.content_id in by_id]


@router.get("/progress/{content_id}", response_model=ProgressOut)
def get_progress(content_id: int, user: User = Depends(get_current_user),
                 db: Session = Depends(get_db)):
    row = db.get(VideoProgress, (user.id, content_id))
    if row is None:
        return ProgressOut(content_id=content_id, last_position_sec=0, percent=0)
    return ProgressOut(content_id=content_id, last_position_sec=row.last_position_sec,
                       percent=row.percent)


@router.put("/progress/{content_id}", response_model=ProgressOut)
def save_progress(content_id: int, body: ProgressIn, user: User = Depends(get_current_user),
                  db: Session = Depends(get_db)):
    get_content_or_404(db, content_id)
    row = db.get(VideoProgress, (user.id, content_id))
    if row is None:
        row = VideoProgress(user_id=user.id, content_id=content_id)
        db.add(row)
    row.last_position_sec = body.last_position_sec
    row.percent = body.percent
    if body.percent >= 50:
        record(db, user.id, content_id, "view", watch_percent=body.percent, once=True)
    if body.percent >= 90:
        record(db, user.id, content_id, "complete", watch_percent=body.percent, once=True)
    db.commit()
    return ProgressOut(content_id=content_id, last_position_sec=row.last_position_sec,
                       percent=row.percent)


# ---------- favoris ----------
@router.get("/favorites", response_model=list[ContentOut])
def list_favorites(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    stmt = (content_query().join(Favorite, Favorite.content_id == Content.id)
            .where(Favorite.user_id == user.id, Content.is_published.is_(True))
            .order_by(Favorite.created_at.desc()))
    return [to_out(c, a, n) for c, a, n in db.execute(stmt).all()]


@router.post("/favorites/{content_id}", status_code=status.HTTP_201_CREATED)
def add_favorite(content_id: int, user: User = Depends(get_current_user),
                 db: Session = Depends(get_db)):
    get_content_or_404(db, content_id)
    if db.get(Favorite, (user.id, content_id)) is None:
        db.add(Favorite(user_id=user.id, content_id=content_id))
        record(db, user.id, content_id, "favorite")
        db.commit()
    return {"favorite": True}


@router.delete("/favorites/{content_id}")
def remove_favorite(content_id: int, user: User = Depends(get_current_user),
                    db: Session = Depends(get_db)):
    fav = db.get(Favorite, (user.id, content_id))
    if fav is not None:
        db.delete(fav)
        db.commit()
    return {"favorite": False}


# ---------- notes ----------
@router.put("/ratings/{content_id}")
def rate(content_id: int, body: RatingIn, user: User = Depends(get_current_user),
         db: Session = Depends(get_db)):
    get_content_or_404(db, content_id)
    row = db.get(Rating, (user.id, content_id))
    if row is None:
        db.add(Rating(user_id=user.id, content_id=content_id, stars=body.stars))
    else:
        row.stars = body.stars
    # une seule interaction "rating" par (user, contenu) : on remplace l'ancienne
    db.execute(delete(Interaction).where(
        Interaction.user_id == user.id, Interaction.content_id == content_id,
        Interaction.type == "rating"))
    record(db, user.id, content_id, "rating", value=body.stars)
    db.commit()
    return {"stars": body.stars}