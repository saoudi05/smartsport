from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from ..database import get_db
from ..models import Category, Content, Interaction, Rating, Tag
from ..schemas import ContentOut, ContentPage

router = APIRouter(prefix="/contents", tags=["contents"])

DURATION_RANGES = {"short": (0, 600), "medium": (600, 1800), "long": (1800, None)}

rating_sq = (
    select(Rating.content_id, func.avg(Rating.stars).label("avg"), func.count().label("cnt"))
    .group_by(Rating.content_id)
    .subquery()
)
popularity_sq = (
    select(Interaction.content_id, func.count().label("pop"))
    .group_by(Interaction.content_id)
    .subquery()
)


def content_query():
    """SELECT Content + note moyenne + nombre de notes (reutilise par favoris, etc.)."""
    return (
        select(Content, rating_sq.c.avg, rating_sq.c.cnt)
        .outerjoin(rating_sq, rating_sq.c.content_id == Content.id)
        .options(selectinload(Content.tags), selectinload(Content.category))
    )


def to_out(content: Content, avg, cnt) -> ContentOut:
    return ContentOut(
        id=content.id, type=content.type, title=content.title, description=content.description,
        sport=content.sport, level=content.level, duration_sec=content.duration_sec,
        category=content.category.name if content.category else None,
        tags=[t.name for t in content.tags], video_url=content.video_url,
        thumbnail_url=content.thumbnail_url, language=content.language,
        avg_rating=round(float(avg), 2) if avg is not None else None,
        ratings_count=cnt or 0,
    )


def build_conds(sport=None, level=None, type=None, category=None, q=None, duration=None) -> list:
    conds = [Content.is_published.is_(True)]
    if sport:
        conds.append(func.lower(Content.sport) == sport.lower())
    if level:
        conds.append(Content.level == level)
    if type:
        conds.append(Content.type == type)
    if category:
        conds.append(Content.category.has(Category.name == category))
    if q:
        like = f"%{q}%"
        conds.append(or_(Content.title.ilike(like), Content.description.ilike(like),
                         Content.tags.any(Tag.name.ilike(like))))
    if duration:
        low, high = DURATION_RANGES[duration]
        conds.append(Content.duration_sec >= low)
        if high is not None:
            conds.append(Content.duration_sec < high)
    return conds


@router.get("", response_model=ContentPage)
def list_contents(
    sport: str | None = None,
    level: Literal["beginner", "intermediate", "advanced"] | None = None,
    type: Literal["video", "exercise", "program", "article"] | None = None,
    category: str | None = None,
    q: str | None = None,
    duration: Literal["short", "medium", "long"] | None = None,
    sort: Literal["popular", "rating", "recent", "duration"] = "popular",
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: Session = Depends(get_db),
):
    conds = build_conds(sport, level, type, category, q, duration)
    total = db.scalar(select(func.count()).select_from(Content).where(*conds)) or 0

    stmt = content_query().outerjoin(popularity_sq, popularity_sq.c.content_id == Content.id).where(*conds)
    if sort == "rating":
        order = rating_sq.c.avg.desc().nulls_last()
    elif sort == "recent":
        order = Content.created_at.desc()
    elif sort == "duration":
        order = Content.duration_sec.asc()
    else:
        order = popularity_sq.c.pop.desc().nulls_last()
    stmt = stmt.order_by(order, Content.id).offset((page - 1) * page_size).limit(page_size)

    rows = db.execute(stmt).all()
    return ContentPage(items=[to_out(c, a, n) for c, a, n in rows], total=total,
                       page=page, page_size=page_size)


@router.get("/facets")
def facets(
    sport: str | None = None,
    level: Literal["beginner", "intermediate", "advanced"] | None = None,
    type: Literal["video", "exercise", "program", "article"] | None = None,
    q: str | None = None,
    duration: Literal["short", "medium", "long"] | None = None,
    db: Session = Depends(get_db),
):
    """Pour chaque filtre : combien de contenus restent si on le choisit, les autres filtres etant appliques.
    Sert a griser les choix qui donneraient une page vide."""
    current = {"sport": sport, "level": level, "type": type, "duration": duration}

    def without(key: str) -> list:
        return build_conds(**{**current, key: None}, q=q)

    out: dict[str, dict[str, int]] = {}
    for key, column in (("sport", Content.sport), ("level", Content.level), ("type", Content.type)):
        rows = db.execute(select(column, func.count()).where(*without(key)).group_by(column)).all()
        out[key] = {name: n for name, n in rows}
    out["duration"] = {}
    for bucket, (low, high) in DURATION_RANGES.items():
        conds = without("duration") + [Content.duration_sec >= low]
        if high is not None:
            conds.append(Content.duration_sec < high)
        out["duration"][bucket] = db.scalar(select(func.count()).select_from(Content).where(*conds)) or 0
    out["total"] = db.scalar(select(func.count()).select_from(Content).where(*build_conds(**current, q=q))) or 0
    return out


@router.get("/{content_id}", response_model=ContentOut)
def get_content(content_id: int, db: Session = Depends(get_db)):
    row = db.execute(
        content_query().where(Content.id == content_id, Content.is_published.is_(True))
    ).first()
    if row is None:
        raise HTTPException(404, "Content not found")
    return to_out(*row)