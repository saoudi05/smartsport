"""Export JSON des interactions des utilisateurs, au meme format que l'import (admin).

Filtre de periode : since / until (dates ISO). L'interface calcule les raccourcis
(aujourd'hui, 7 jours, 15 jours, 30 jours ...).
"""
from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..datasource import DATA_SOURCES, current_data_source, user_condition
from ..deps import require_admin
from ..models import Event, Interaction, User

router = APIRouter(prefix="/admin/export", tags=["admin-export"], dependencies=[Depends(require_admin)])
MAX_ROWS = 50000


def iso(dt) -> str:
    return (dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)).isoformat().replace("+00:00", "Z")


def aware(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def conditions(db: Session, data: str | None, user_id: int | None, since, until, time_col_i, time_col_e):
    data = data if data in DATA_SOURCES else current_data_source(db)
    cond = user_condition(data)
    since, until = aware(since), aware(until)

    def build(time_col):
        out = []
        if cond is not None:
            out.append(cond)
        if user_id:
            out.append(User.id == user_id)
        if since is not None:
            out.append(time_col >= since)
        if until is not None:
            out.append(time_col < until)
        return out

    return data, build(time_col_i), build(time_col_e)


@router.get("/summary")
def export_summary(data: str | None = None, user_id: int | None = None,
                   since: datetime | None = None, until: datetime | None = None,
                   db: Session = Depends(get_db)):
    """Combien de lignes contiendra le fichier pour cette periode (affiche avant de telecharger)."""
    data, wi, we = conditions(db, data, user_id, since, until, Interaction.created_at, Event.occurred_at)
    q_i = select(func.count(), func.count(func.distinct(Interaction.user_id))) \
        .select_from(Interaction).join(User, User.id == Interaction.user_id)
    q_e = select(func.count()).select_from(Event).join(User, User.id == Event.user_id)
    for c in wi:
        q_i = q_i.where(c)
    for c in we:
        q_e = q_e.where(c)
    n_inter, n_users = db.execute(q_i).one()
    return {"data_source": data, "interactions": n_inter or 0, "users": n_users or 0,
            "events": db.scalar(q_e) or 0, "max_rows": MAX_ROWS}


@router.get("/interactions")
def export_interactions(
    data: str | None = None,
    include_events: bool = True,
    user_id: int | None = None,
    since: datetime | None = None,
    until: datetime | None = None,
    db: Session = Depends(get_db),
):
    """Fichier reimportable tel quel (les doublons sont ignores a la reimportation)."""
    data, wi, we = conditions(db, data, user_id, since, until, Interaction.created_at, Event.occurred_at)

    q = select(User.email, Interaction).join(User, User.id == Interaction.user_id)
    for c in wi:
        q = q.where(c)
    rows = db.execute(q.order_by(Interaction.created_at, Interaction.id).limit(MAX_ROWS)).all()
    interactions = [{
        "user_email": email, "content_id": i.content_id, "type": i.type, "value": i.value,
        "watch_percent": i.watch_percent, "created_at": iso(i.created_at),
    } for email, i in rows]

    events = []
    if include_events:
        eq = select(User.email, Event).join(User, User.id == Event.user_id)
        for c in we:
            eq = eq.where(c)
        for email, e in db.execute(eq.order_by(Event.occurred_at, Event.id).limit(MAX_ROWS)).all():
            events.append({
                "user_email": email, "event_id": e.event_id, "session_id": e.session_id,
                "sequence": e.sequence, "content_id": e.content_id, "event_type": e.event_type,
                "occurred_at": iso(e.occurred_at), "position_seconds": e.position_seconds,
                "payload": e.payload or {},
            })

    return JSONResponse(
        {"format": "smartsport-interactions", "data_source": data,
         "period": {"since": iso(since) if since else None, "until": iso(until) if until else None},
         "interactions": interactions, "events": events},
        headers={"Content-Disposition": 'attachment; filename="smartsport-interactions.json"'},
    )