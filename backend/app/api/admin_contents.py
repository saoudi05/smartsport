"""CRUD des contenus (admin) : lister, ajouter, modifier, masquer, supprimer."""
import json
import re
import urllib.error
import urllib.parse
import urllib.request
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session

from ..config import settings
from ..database import get_db
from ..deps import require_admin
from ..models import Content, Event, Favorite, Interaction, ProgramItem, Rating, VideoProgress
from ..scripts.common import get_category, get_tags
from ..scripts.import_youtube import parse_duration
from .contents import content_query, popularity_sq, to_out

router = APIRouter(prefix="/admin/contents", tags=["admin-contents"], dependencies=[Depends(require_admin)])

Sport = Literal["Fitness", "Musculation", "Football", "Running", "Yoga", "Natation"]
Level = Literal["beginner", "intermediate", "advanced"]
Type = Literal["video", "exercise", "program", "article"]
# watch?v=ID, youtu.be/ID, shorts/ID, embed/ID, live/ID
YOUTUBE_RE = re.compile(r"(?:youtube(?:-nocookie)?\.com/(?:watch\?(?:[^#]*&)?v=|shorts/|embed/|live/)|youtu\.be/)([\w-]{11})(?![\w-])")
MIN_TEXT = {"program": 300, "article": 100}   # un programme ou un article sans texte n'a rien a montrer


class ContentIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    type: Type
    title: str = Field(min_length=3, max_length=255)
    description: str = Field(default="", max_length=20000)
    sport: Sport
    level: Level
    duration_min: float = Field(gt=0, le=600)
    category: str = Field(default="", max_length=80)
    tags: list[str] = Field(default=[], max_length=20)
    video_url: str = Field(default="", max_length=500)
    thumbnail_url: str = Field(default="", max_length=500, pattern=r"^(https?://\S+)?$")
    language: Literal["fr", "en", "ar"] = "fr"
    is_published: bool = True


class PublishIn(BaseModel):
    is_published: bool


def youtube_id(url: str) -> str | None:
    match = YOUTUBE_RE.search(url or "")
    return match.group(1) if match else None


def find_video(db: Session, video_id: str, except_id: int | None = None) -> Content | None:
    # autoescape : "_" est un caractere joker en SQL et il est permis dans un identifiant YouTube
    stmt = select(Content).where(Content.video_url.contains(video_id, autoescape=True))
    if except_id is not None:
        stmt = stmt.where(Content.id != except_id)
    return db.scalars(stmt.limit(1)).first()


def get_or_404(db: Session, content_id: int) -> Content:
    content = db.get(Content, content_id)
    if content is None:
        raise HTTPException(404, "Ce contenu n'existe plus.")
    return content


def apply(db: Session, content: Content, body: ContentIn) -> None:
    video_id = youtube_id(body.video_url)
    if body.type == "video" and not video_id:
        raise HTTPException(422, "Une vidéo doit avoir un lien YouTube valide.")
    if body.video_url and not video_id:
        raise HTTPException(422, "Le lien vidéo n'est pas un lien YouTube valide.")
    if len(body.description) < MIN_TEXT.get(body.type, 0):
        what = "du programme (semaines et séances)" if body.type == "program" else "de l'article"
        raise HTTPException(422, f"Écris le texte {what} : au moins {MIN_TEXT[body.type]} caractères "
                                 f"({len(body.description)} pour l'instant).")
    if video_id:
        other = find_video(db, video_id, content.id)
        if other is not None:
            raise HTTPException(409, f"Cette vidéo est déjà dans le catalogue : n° {other.id}, « {other.title} ».")

    content.type, content.title, content.description = body.type, body.title, body.description
    content.sport, content.level, content.language = body.sport, body.level, body.language
    content.duration_sec = round(body.duration_min * 60)
    content.is_published = body.is_published
    content.video_url = f"https://www.youtube.com/watch?v={video_id}" if video_id else None
    content.thumbnail_url = body.thumbnail_url or (
        f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg" if video_id else None)
    if content.source == "youtube" and video_id:
        content.external_id = video_id
    content.category = get_category(db, body.category) if body.category else None
    content.tags = get_tags(db, body.tags)


def row_out(content: Content, avg, cnt, interactions) -> dict:
    return {**to_out(content, avg, cnt).model_dump(), "is_published": content.is_published,
            "source": content.source, "interactions": interactions or 0}


def one(db: Session, content_id: int) -> dict:
    row = db.execute(content_query().add_columns(popularity_sq.c.pop)
                     .outerjoin(popularity_sq, popularity_sq.c.content_id == Content.id)
                     .where(Content.id == content_id)).one()
    return row_out(*row)


@router.get("")
def list_all(q: str | None = None, type: Type | None = None, sport: Sport | None = None,
             level: Level | None = None, state: Literal["published", "hidden"] | None = None,
             page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100),
             db: Session = Depends(get_db)):
    conds = []
    if q and q.strip():
        text = q.strip()
        match = [Content.title.icontains(text, autoescape=True)]
        if text.isdigit():
            match.append(Content.id == int(text[:9]))
        conds.append(or_(*match))
    for column, value in ((Content.type, type), (Content.sport, sport), (Content.level, level)):
        if value:
            conds.append(column == value)
    if state:
        conds.append(Content.is_published.is_(state == "published"))
    total = db.scalar(select(func.count()).select_from(Content).where(*conds)) or 0
    rows = db.execute(content_query().add_columns(popularity_sq.c.pop)
                      .outerjoin(popularity_sq, popularity_sq.c.content_id == Content.id)
                      .where(*conds).order_by(Content.id.desc())
                      .offset((page - 1) * page_size).limit(page_size)).all()
    return {"total": total, "page": page, "page_size": page_size, "items": [row_out(*r) for r in rows]}


def fetch_json(url: str) -> dict:
    with urllib.request.urlopen(url, timeout=8) as resp:
        return json.load(resp)


@router.get("/youtube")
def youtube_info(url: str, except_id: int | None = None, db: Session = Depends(get_db)):
    """Titre, miniature et (si YOUTUBE_API_KEY est definie) duree d'une video, pour remplir le formulaire."""
    video_id = youtube_id(url)
    if not video_id:
        raise HTTPException(422, "Ce lien n'est pas un lien YouTube valide.")
    other = find_video(db, video_id, except_id)
    if other is not None:
        raise HTTPException(409, f"Cette vidéo est déjà dans le catalogue : n° {other.id}, « {other.title} ».")
    page = f"https://www.youtube.com/watch?v={video_id}"
    try:
        info = fetch_json("https://www.youtube.com/oembed?format=json&url=" + urllib.parse.quote(page, safe=""))
    except urllib.error.HTTPError as err:
        if err.code in (400, 401, 403, 404):
            raise HTTPException(422, "YouTube ne permet pas de lire cette vidéo ici (supprimée, privée ou intégration interdite).")
        raise HTTPException(502, "YouTube ne répond pas. Réessaie, ou remplis les champs à la main.")
    except (OSError, ValueError):
        raise HTTPException(502, "YouTube ne répond pas. Réessaie, ou remplis les champs à la main.")

    duration = 0
    if settings.youtube_api_key:
        try:
            query = urllib.parse.urlencode({"part": "contentDetails", "id": video_id, "key": settings.youtube_api_key})
            items = fetch_json(f"https://www.googleapis.com/youtube/v3/videos?{query}").get("items", [])
            duration = parse_duration(items[0]["contentDetails"].get("duration", "")) if items else 0
        except (OSError, ValueError, KeyError):
            pass                                  # la duree reste a saisir a la main
    return {"video_url": page, "title": info.get("title", ""), "duration_sec": duration,
            "thumbnail_url": f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg"}


@router.post("", status_code=status.HTTP_201_CREATED)
def create(body: ContentIn, db: Session = Depends(get_db)):
    content = Content(source="manual")
    with db.no_autoflush:
        apply(db, content, body)
    db.add(content)
    db.commit()
    return one(db, content.id)


@router.put("/{content_id}")
def update(content_id: int, body: ContentIn, db: Session = Depends(get_db)):
    content = get_or_404(db, content_id)
    apply(db, content, body)
    db.commit()
    return one(db, content_id)


@router.patch("/{content_id}")
def publish(content_id: int, body: PublishIn, db: Session = Depends(get_db)):
    """Masquer garde les interactions : c'est le choix normal pour retirer un contenu du catalogue."""
    get_or_404(db, content_id).is_published = body.is_published
    db.commit()
    return one(db, content_id)


@router.delete("/{content_id}")
def remove(content_id: int, db: Session = Depends(get_db)):
    """Suppression definitive, avec toutes les donnees des utilisateurs sur ce contenu."""
    content = get_or_404(db, content_id)
    deleted = db.execute(delete(Interaction).where(Interaction.content_id == content_id)).rowcount
    for model in (Event, Favorite, Rating, VideoProgress):
        db.execute(delete(model).where(model.content_id == content_id))
    db.execute(delete(ProgramItem).where(or_(ProgramItem.program_id == content_id,
                                             ProgramItem.content_id == content_id)))
    db.delete(content)
    db.commit()
    return {"deleted": content_id, "interactions_deleted": deleted}