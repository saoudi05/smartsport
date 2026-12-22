"""Construit, a partir de la base, la matrice utilisateur x contenu des interactions reelles."""
from dataclasses import dataclass, field

import numpy as np
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from ..datasource import user_condition
from ..models import Content, Interaction, User

# Poids d'interet (cahier des charges 3.5). Chaque type compte une seule fois par (user, contenu).
WEIGHTS = {"click": 1.0, "view": 2.0, "complete": 3.0, "favorite": 4.0}
STRONG = {"complete", "favorite", "rating"}   # contenus consideres comme "deja vus / aimes"
# Calibrage de gouts : 1 = j'aime, 0 = bof, -1 = pas pour moi
CALIBRATION = {1: 4.0, 0: 0.5, -1: -2.0}


def rating_score(stars: float) -> float:
    if stars >= 4:
        return 5.0
    if stars >= 3:
        return 1.0
    return -2.0


@dataclass
class Dataset:
    content_ids: list[int]
    titles: list[str]
    texts: list[str]
    sports: list[str]
    levels: list[str]
    user_ids: list[int]
    matrix: np.ndarray            # utilisateurs x contenus, valeurs de 0 a 1
    seen: np.ndarray              # utilisateurs x contenus, True si complete / favori / note
    idx: dict[int, int] = field(init=False)
    uidx: dict[int, int] = field(init=False)

    def __post_init__(self) -> None:
        self.idx = {c: i for i, c in enumerate(self.content_ids)}
        self.uidx = {u: i for i, u in enumerate(self.user_ids)}

    @property
    def popularity(self) -> np.ndarray:
        return (self.matrix > 0).sum(axis=0).astype(float)


def content_text(c: Content) -> str:
    parts = [c.title, c.title, c.description, c.sport, c.level,
             c.category.name if c.category else "", " ".join(t.name for t in c.tags)]
    return " ".join(p for p in parts if p)


def load_dataset(db: Session, data: str) -> Dataset:
    contents = db.scalars(
        select(Content).options(selectinload(Content.tags), selectinload(Content.category))
        .where(Content.is_published.is_(True)).order_by(Content.id)
    ).all()
    idx = {c.id: i for i, c in enumerate(contents)}

    query = select(Interaction.user_id, Interaction.content_id, Interaction.type, Interaction.value) \
        .join(User, User.id == Interaction.user_id)
    cond = user_condition(data)
    if cond is not None:
        query = query.where(cond)

    types: dict[tuple[int, int], set[str]] = {}
    rating: dict[tuple[int, int], float] = {}
    calib: dict[tuple[int, int], int] = {}
    for user_id, content_id, kind, value in db.execute(query).all():
        if content_id not in idx:
            continue
        key = (user_id, content_id)
        if kind == "rating":
            rating[key] = value
        elif kind == "calibration":
            calib[key] = int(round(value))
        elif kind in WEIGHTS:
            types.setdefault(key, set()).add(kind)

    keys = set(types) | set(rating) | set(calib)
    user_ids = sorted({u for u, _ in keys})
    uidx = {u: i for i, u in enumerate(user_ids)}
    matrix = np.zeros((len(user_ids), len(contents)), dtype=float)
    seen = np.zeros_like(matrix, dtype=bool)
    for (u, c) in keys:
        score = sum(WEIGHTS[k] for k in types.get((u, c), ()))
        if (u, c) in rating:
            score += rating_score(rating[(u, c)])
        if (u, c) in calib:
            score += CALIBRATION.get(calib[(u, c)], 0.0)
        matrix[uidx[u], idx[c]] = min(max(score, 0.0), 10.0) / 10.0
        kinds = types.get((u, c), set())
        seen[uidx[u], idx[c]] = bool(kinds & STRONG) or (u, c) in rating or (u, c) in calib

    return Dataset(
        content_ids=[c.id for c in contents], titles=[c.title for c in contents],
        texts=[content_text(c) for c in contents], sports=[c.sport for c in contents],
        levels=[c.level for c in contents], user_ids=user_ids, matrix=matrix, seen=seen,
    )