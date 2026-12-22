"""Analytics admin : vue d'ensemble, evenements, interactions, contenus et carte des passages."""
import math
from collections import defaultdict

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..datasource import DATA_SOURCES, current_data_source, is_synthetic_email, user_condition
from ..deps import require_admin
from ..models import Content, Event, Favorite, Interaction, Rating, User

router = APIRouter(prefix="/admin/analytics", tags=["admin-analytics"],
                   dependencies=[Depends(require_admin)])


def resolve_data(db: Session, data: str | None) -> str:
    if data is None:
        return current_data_source(db)
    if data not in DATA_SOURCES:
        raise HTTPException(422, "data doit valoir real, synthetic ou all")
    return data


def watched_seconds(payload: dict) -> float:
    a, b = payload.get("from_seconds"), payload.get("to_seconds")
    return float(b) - float(a) if isinstance(a, (int, float)) and isinstance(b, (int, float)) else 0.0


@router.get("/overview")
def overview(data: str | None = None, db: Session = Depends(get_db)):
    data = resolve_data(db, data)
    cond = user_condition(data)

    def where(stmt):
        return stmt if cond is None else stmt.where(cond)

    users = db.scalar(where(select(func.count()).select_from(User))) or 0
    by_inter = dict(db.execute(where(select(Interaction.type, func.count())
                                     .join(User, User.id == Interaction.user_id)
                                     .group_by(Interaction.type))).all())
    by_event = dict(db.execute(where(select(Event.event_type, func.count())
                                     .join(User, User.id == Event.user_id)
                                     .group_by(Event.event_type))).all())
    heartbeats = db.scalars(where(select(Event.payload).join(User, User.id == Event.user_id)
                                  .where(Event.event_type == "heartbeat"))).all()
    favorites = db.scalar(where(select(func.count()).select_from(Favorite)
                                .join(User, User.id == Favorite.user_id))) or 0
    return {
        "data_source": data, "users": users,
        "contents": db.scalar(select(func.count()).select_from(Content)) or 0,
        "interactions": sum(by_inter.values()), "interactions_by_type": by_inter,
        "events": sum(by_event.values()), "events_by_type": by_event,
        "favorites": favorites,
        "watch_seconds": round(sum(watched_seconds(p) for p in heartbeats), 1),
    }


# "/playback" et non "/events" : les bloqueurs de publicite (liste EasyPrivacy) bloquent toute URL
# contenant "/analytics/event", et la liste restait vide dans le navigateur.
@router.get("/playback")
def list_events(event_type: str | None = None, content_id: int | None = None,
                user_id: int | None = None, data: str | None = None,
                page: int = Query(1, ge=1), page_size: int = Query(25, ge=1, le=100),
                db: Session = Depends(get_db)):
    cond = user_condition(resolve_data(db, data))
    # outer join sur Content : un evenement ne disparait jamais de la liste, meme si son contenu manque
    stmt = (select(Event, User.email, Content.title).join(User, User.id == Event.user_id)
            .join(Content, Content.id == Event.content_id, isouter=True))
    count = select(func.count()).select_from(Event).join(User, User.id == Event.user_id)
    for c in (cond,
              Event.event_type == event_type if event_type else None,
              Event.content_id == content_id if content_id else None,
              Event.user_id == user_id if user_id else None):
        if c is not None:
            stmt, count = stmt.where(c), count.where(c)
    rows = db.execute(stmt.order_by(Event.occurred_at.desc(), Event.id.desc())
                      .offset((page - 1) * page_size).limit(page_size)).all()
    return {"total": db.scalar(count) or 0, "page": page, "page_size": page_size,
            "items": [{"id": e.id, "event_type": e.event_type, "user": email, "user_id": e.user_id,
                       "synthetic": is_synthetic_email(email), "content_id": e.content_id,
                       "content": title or "(contenu supprimé)", "position_seconds": e.position_seconds or 0,
                       "payload": e.payload or {}, "occurred_at": e.occurred_at} for e, email, title in rows]}


@router.get("/interactions")
def list_interactions(type: str | None = None, content_id: int | None = None,
                      user_id: int | None = None, data: str | None = None,
                      page: int = Query(1, ge=1), page_size: int = Query(25, ge=1, le=100),
                      db: Session = Depends(get_db)):
    cond = user_condition(resolve_data(db, data))
    stmt = (select(Interaction, User.email, Content.title).join(User, User.id == Interaction.user_id)
            .join(Content, Content.id == Interaction.content_id, isouter=True))
    count = select(func.count()).select_from(Interaction).join(User, User.id == Interaction.user_id)
    for c in (cond,
              Interaction.type == type if type else None,
              Interaction.content_id == content_id if content_id else None,
              Interaction.user_id == user_id if user_id else None):
        if c is not None:
            stmt, count = stmt.where(c), count.where(c)
    rows = db.execute(stmt.order_by(Interaction.created_at.desc(), Interaction.id.desc())
                      .offset((page - 1) * page_size).limit(page_size)).all()
    return {"total": db.scalar(count) or 0, "page": page, "page_size": page_size,
            "items": [{"id": i.id, "type": i.type, "user": email, "user_id": i.user_id,
                       "synthetic": is_synthetic_email(email), "content_id": i.content_id,
                       "content": title or "(contenu supprimé)", "value": i.value or 0,
                       "watch_percent": i.watch_percent or 0,
                       "created_at": i.created_at} for i, email, title in rows]}


@router.get("/top-contents")
def top_contents(data: str | None = None, limit: int = Query(10, ge=1, le=50),
                 db: Session = Depends(get_db)):
    cond = user_condition(resolve_data(db, data))

    def grouped(model, *cols):
        stmt = select(model.content_id, *cols).join(User, User.id == model.user_id)
        if cond is not None:
            stmt = stmt.where(cond)
        return stmt

    users_by = defaultdict(set)
    for cid, uid in db.execute(grouped(Interaction, Interaction.user_id)).all():
        users_by[cid].add(uid)
    counts = defaultdict(lambda: defaultdict(int))
    for cid, kind, n in db.execute(grouped(Interaction, Interaction.type, func.count())
                                   .group_by(Interaction.content_id, Interaction.type)).all():
        counts[cid][kind] = n
    ratings = {cid: (avg, n) for cid, avg, n in db.execute(
        grouped(Rating, func.avg(Rating.stars), func.count()).group_by(Rating.content_id)).all()}
    watch = defaultdict(float)
    hb = select(Event.content_id, Event.payload).join(User, User.id == Event.user_id) \
        .where(Event.event_type == "heartbeat")
    if cond is not None:
        hb = hb.where(cond)
    for cid, payload in db.execute(hb).all():
        watch[cid] += watched_seconds(payload)
    meta = {cid: (title, sport) for cid, title, sport in
            db.execute(select(Content.id, Content.title, Content.sport)).all()}
    rows = [{"content_id": cid, "title": meta.get(cid, ("?", ""))[0], "sport": meta.get(cid, ("?", ""))[1],
             "users": len(users), "views": counts[cid]["view"], "completes": counts[cid]["complete"],
             "favorites": counts[cid]["favorite"],
             "avg_rating": round(float(ratings[cid][0]), 2) if cid in ratings else None,
             "ratings": ratings[cid][1] if cid in ratings else 0,
             "watch_seconds": round(watch[cid], 1)} for cid, users in users_by.items()]
    rows.sort(key=lambda r: (r["users"], r["watch_seconds"]), reverse=True)
    return rows[:limit]


@router.get("/passage-map")
def passage_map(content_id: int, segment: int = Query(10, ge=5, le=60), data: str | None = None,
                db: Session = Depends(get_db)):
    """Carte des passages : par segment, qui a visionne, revu, saute."""
    content = db.get(Content, content_id)
    if content is None:
        raise HTTPException(404, "Contenu inconnu")
    cond = user_condition(resolve_data(db, data))

    stmt = (select(Event.user_id, Event.session_id, Event.sequence, Event.event_type, Event.payload)
            .join(User, User.id == Event.user_id)
            .where(Event.content_id == content_id, Event.event_type.in_(("heartbeat", "seek")))
            .order_by(Event.user_id, Event.session_id, Event.sequence))
    participants_stmt = (select(func.count(func.distinct(Event.user_id))).join(User, User.id == Event.user_id)
                         .where(Event.content_id == content_id))
    if cond is not None:
        stmt, participants_stmt = stmt.where(cond), participants_stmt.where(cond)
    rows = db.execute(stmt).all()

    # 1) chaque session : les intervalles joues consecutifs forment un "passage"
    passes: dict[int, list[tuple[float, float]]] = defaultdict(list)
    forward_skips: dict[int, list[tuple[float, float]]] = defaultdict(list)
    current: dict[tuple[int, str], list[float]] = {}
    for user_id, session, _seq, kind, payload in rows:
        a, b = payload.get("from_seconds"), payload.get("to_seconds")
        if not isinstance(a, (int, float)) or not isinstance(b, (int, float)):
            continue
        key = (user_id, session)
        if kind == "heartbeat":
            cur = current.get(key)
            if cur and abs(a - cur[1]) <= 0.6:
                cur[1] = b
            else:
                if cur:
                    passes[user_id].append((cur[0], cur[1]))
                current[key] = [a, b]
        elif kind == "seek" and payload.get("reason") != "resume" and b > a:
            forward_skips[user_id].append((a, b))
    for (user_id, _s), cur in current.items():
        passes[user_id].append((cur[0], cur[1]))

    longest = max([b for ps in passes.values() for _, b in ps] + [0])
    duration = content.duration_sec or int(math.ceil(longest))
    n = max(1, int(math.ceil(duration / segment)))
    min_overlap = min(1.0, segment * 0.1)

    viewers, reviewed, skipped = [0] * n, [0] * n, [0] * n
    for user_id, ps in passes.items():
        count = [0] * n
        for a, b in ps:
            for s in range(int(a // segment), min(n, int(math.ceil(b / segment)))):
                if min(b, (s + 1) * segment) - max(a, s * segment) >= min_overlap:
                    count[s] += 1
        for s, c in enumerate(count):
            viewers[s] += c >= 1
            reviewed[s] += c >= 2
    for user_id, jumps in forward_skips.items():
        hit = set()
        for a, b in jumps:
            for s in range(n):
                if s * segment >= a and (s + 1) * segment <= b:
                    hit.add(s)
        for s in hit:
            skipped[s] += 1

    return {
        "content_id": content_id, "title": content.title, "duration_sec": duration,
        "segment_seconds": segment, "participants": db.scalar(participants_stmt) or 0,
        "viewers_total": sum(1 for ps in passes.values() if ps),
        "segments": [{"index": s, "start": s * segment, "end": min(duration, (s + 1) * segment),
                      "viewers": viewers[s], "reviewed": reviewed[s], "skipped": skipped[s]}
                     for s in range(n)],
    }