"""Tableau de bord admin : activite d'une periode, comparee a la periode precedente."""
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..datasource import DATA_SOURCES, current_data_source, get_setting, user_condition
from ..deps import require_admin
from ..models import Content, Event, Interaction, User
from ..recsys import registry
from .analytics import watched_seconds
from .recsys import active_algorithm

router = APIRouter(prefix="/admin/dashboard", tags=["admin-dashboard"], dependencies=[Depends(require_admin)])


def aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


@router.get("")
def dashboard(data: str | None = None, days: int = Query(30, ge=7, le=90),
              tz_offset: int = Query(0, ge=-840, le=840, description="Minutes a ajouter a UTC (heure locale)"),
              db: Session = Depends(get_db)):
    data = data or current_data_source(db)
    if data not in DATA_SOURCES:
        raise HTTPException(422, "data doit valoir real, synthetic ou all")
    cond = user_condition(data)

    def scoped(stmt):
        return stmt if cond is None else stmt.where(cond)

    shift = timedelta(minutes=tz_offset)
    now = datetime.now(timezone.utc)
    today = (now + shift).date()
    first_day = today - timedelta(days=days - 1)
    start = datetime(first_day.year, first_day.month, first_day.day, tzinfo=timezone.utc) - shift
    # periode precedente de meme duree, arretee a la meme heure : sinon la journee en cours fausse l'ecart
    prev_start, prev_end = start - timedelta(days=days), now - timedelta(days=days)

    rows = db.execute(scoped(
        select(Interaction.created_at, Interaction.user_id, Interaction.content_id, Interaction.type, Interaction.value,
               Content.type, Content.sport)
        .join(User, User.id == Interaction.user_id).join(Content, Content.id == Interaction.content_id)
        .where(Interaction.created_at >= prev_start, Interaction.created_at <= now))).all()

    per_day, users_day = Counter(), defaultdict(set)
    sports, active, prev_active = Counter(), set(), set()
    total = prev_total = 0
    stars, prev_stars = [], []
    opened, viewed, completed = set(), set(), set()
    content_users = defaultdict(set)
    for created, user_id, content_id, kind, value, content_type, sport in rows:
        created = aware(created)
        if created < start:
            if created <= prev_end:
                prev_total += 1
                prev_active.add(user_id)
                if kind == "rating":
                    prev_stars.append(value)
            continue
        day = (created + shift).date()
        total += 1
        per_day[day] += 1
        users_day[day].add(user_id)
        active.add(user_id)
        sports[sport] += 1
        content_users[content_id].add(user_id)
        if kind == "rating":
            stars.append(value)
        if content_type == "video" and kind in ("click", "view", "complete"):
            pair = (user_id, content_id)
            opened.add(pair)                      # une video vue ou terminee a forcement ete ouverte
            if kind in ("view", "complete"):
                viewed.add(pair)
            if kind == "complete":
                completed.add(pair)

    watch = prev_watch = 0.0
    for at, payload in db.execute(scoped(
            select(Event.occurred_at, Event.payload).join(User, User.id == Event.user_id)
            .where(Event.event_type == "heartbeat", Event.occurred_at >= prev_start, Event.occurred_at <= now))).all():
        at = aware(at)
        if at >= start:
            watch += watched_seconds(payload or {})
        elif at <= prev_end:
            prev_watch += watched_seconds(payload or {})

    def signups(a: datetime, b: datetime) -> int:
        return db.scalar(scoped(select(func.count()).select_from(User)
                                .where(User.role != "admin", User.created_at >= a, User.created_at <= b))) or 0

    top_ids = sorted(content_users, key=lambda c: (-len(content_users[c]), c))[:5]
    top = {c.id: c for c in db.scalars(select(Content).where(Content.id.in_(top_ids)))} if top_ids else {}

    # etat general, independant de la periode
    published = db.scalar(select(func.count()).select_from(Content).where(Content.is_published.is_(True))) or 0
    hidden = db.scalar(select(func.count()).select_from(Content).where(Content.is_published.is_(False))) or 0
    touched = db.scalar(scoped(select(func.count(func.distinct(Interaction.content_id)))
                               .join(User, User.id == Interaction.user_id)
                               .join(Content, Content.id == Interaction.content_id)
                               .where(Content.is_published.is_(True)))) or 0
    members = db.scalar(scoped(select(func.count()).select_from(User).where(User.role != "admin"))) or 0
    silent = db.scalar(scoped(select(func.count()).select_from(User).where(
        User.role != "admin", ~select(Interaction.id).where(Interaction.user_id == User.id).exists()))) or 0

    algo_id = active_algorithm(db)
    evaluation = get_setting(db, "last_evaluation", None)
    best = max(evaluation["results"], key=lambda r: r["metrics"]["ndcg"]) \
        if evaluation and evaluation.get("results") and evaluation.get("users_evaluated") else None

    def mean(values: list) -> float | None:
        return round(sum(values) / len(values), 2) if values else None

    calendar = [first_day + timedelta(days=i) for i in range(days)]
    return {
        "data_source": data, "days": days,
        "kpis": {
            "active_users": {"value": len(active), "previous": len(prev_active)},
            "interactions": {"value": total, "previous": prev_total},
            "watch_seconds": {"value": round(watch), "previous": round(prev_watch)},
            "signups": {"value": signups(start, now), "previous": signups(prev_start, prev_end)},
            "avg_rating": {"value": mean(stars), "previous": mean(prev_stars)},
        },
        "daily": [{"day": d.isoformat(), "interactions": per_day[d], "users": len(users_day[d])} for d in calendar],
        "sports": [{"sport": s, "interactions": n} for s, n in sports.most_common()],
        "videos": {"opened": len(opened), "viewed": len(viewed), "completed": len(completed)},
        "top_contents": [{"content_id": i, "title": top[i].title, "type": top[i].type, "sport": top[i].sport,
                          "is_published": top[i].is_published, "users": len(content_users[i])}
                         for i in top_ids if i in top],
        "catalogue": {"published": published, "hidden": hidden, "never_used": published - touched},
        "members": {"total": members, "without_interaction": silent},
        "engine": {
            "id": algo_id, "name": registry.ALGORITHMS[algo_id].name,
            "evaluated_at": evaluation["ran_at"] if best else None,
            "users_evaluated": evaluation["users_evaluated"] if best else 0,
            "best_name": best["name"] if best else None,
            "best_ndcg": best["metrics"]["ndcg"] if best else None,
        },
    }