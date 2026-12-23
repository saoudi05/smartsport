"""CRUD des utilisateurs (admin) : lister, ajouter, modifier, supprimer."""
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session

from ..database import get_db
from ..datasource import is_synthetic_email, user_condition
from ..deps import require_admin
from ..models import Event, Favorite, Interaction, Rating, User, VideoProgress
from ..security import hash_password

router = APIRouter(prefix="/admin/accounts", tags=["admin-accounts"], dependencies=[Depends(require_admin)])

Sport = Literal["Fitness", "Musculation", "Football", "Running", "Yoga", "Natation"]
Level = Literal["beginner", "intermediate", "advanced"]
Role = Literal["user", "admin"]

activity_sq = (
    select(Interaction.user_id, func.count().label("n"), func.max(Interaction.created_at).label("last"))
    .group_by(Interaction.user_id).subquery()
)


class AccountIn(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    email: EmailStr
    name: str = Field(default="", max_length=120)
    role: Role = "user"
    level: Level | None = None
    preferred_sports: list[Sport] = []


class AccountCreate(AccountIn):
    password: str = Field(min_length=8, max_length=64)


class AccountUpdate(AccountIn):
    password: str | None = Field(default=None, min_length=8, max_length=64)   # vide = inchange


def get_or_404(db: Session, user_id: int) -> User:
    user = db.get(User, user_id)
    if user is None:
        raise HTTPException(404, "Cet utilisateur n'existe plus.")
    return user


def check_email(db: Session, email: str, except_id: int | None = None) -> None:
    other = db.scalar(select(User.id).where(func.lower(User.email) == email))
    if other is not None and other != except_id:
        raise HTTPException(409, "Un compte utilise déjà cet email.")


def row_out(user: User, n, last) -> dict:
    return {"id": user.id, "email": user.email, "name": user.name, "role": user.role, "level": user.level,
            "preferred_sports": user.preferred_sports or [], "synthetic": is_synthetic_email(user.email),
            "interactions": n or 0, "last_activity": last, "created_at": user.created_at}


def account_query():
    return select(User, activity_sq.c.n, activity_sq.c.last).outerjoin(activity_sq, activity_sq.c.user_id == User.id)


def one(db: Session, user_id: int) -> dict:
    return row_out(*db.execute(account_query().where(User.id == user_id)).one())


@router.get("")
def list_accounts(q: str | None = None, role: Role | None = None,
                  data: Literal["real", "synthetic", "all"] = "real",
                  sort: Literal["recent", "active"] = "recent",
                  page: int = Query(1, ge=1), page_size: int = Query(20, ge=1, le=100),
                  db: Session = Depends(get_db)):
    conds = []
    cond = user_condition(data)
    if cond is not None:
        conds.append(cond)
    if q and q.strip():
        text = q.strip()
        conds.append(or_(User.email.icontains(text, autoescape=True), User.name.icontains(text, autoescape=True)))
    if role:
        conds.append(User.role == role)
    total = db.scalar(select(func.count()).select_from(User).where(*conds)) or 0
    order = activity_sq.c.n.desc().nulls_last() if sort == "active" else User.created_at.desc()
    rows = db.execute(account_query().where(*conds).order_by(order, User.id.desc())
                      .offset((page - 1) * page_size).limit(page_size)).all()
    return {"total": total, "page": page, "page_size": page_size, "items": [row_out(*r) for r in rows]}


@router.post("", status_code=status.HTTP_201_CREATED)
def create(body: AccountCreate, db: Session = Depends(get_db)):
    email = body.email.lower()
    if is_synthetic_email(email):
        raise HTTPException(422, "Ce domaine est réservé aux comptes synthétiques.")
    check_email(db, email)
    user = User(email=email, password_hash=hash_password(body.password), name=body.name, role=body.role,
                level=body.level, preferred_sports=list(dict.fromkeys(body.preferred_sports)))
    db.add(user)
    db.commit()
    return one(db, user.id)


@router.put("/{user_id}")
def update(user_id: int, body: AccountUpdate, me: User = Depends(require_admin), db: Session = Depends(get_db)):
    user = get_or_404(db, user_id)
    email = body.email.lower()
    if user.id == me.id and body.role != "admin":
        raise HTTPException(409, "Tu ne peux pas retirer ton propre rôle admin.")
    if is_synthetic_email(email) != is_synthetic_email(user.email):
        # l'email decide si le compte est reel ou synthetique : le changer melangerait les donnees
        raise HTTPException(422, "Un compte réel ne peut pas devenir synthétique, ni l'inverse.")
    check_email(db, email, user.id)
    user.email, user.name, user.role, user.level = email, body.name, body.role, body.level
    user.preferred_sports = list(dict.fromkeys(body.preferred_sports))
    if body.password:
        user.password_hash = hash_password(body.password)
    db.commit()
    return one(db, user_id)


@router.delete("/{user_id}")
def remove(user_id: int, me: User = Depends(require_admin), db: Session = Depends(get_db)):
    """Suppression definitive du compte et de toutes ses donnees."""
    user = get_or_404(db, user_id)
    if user.id == me.id:
        raise HTTPException(409, "Tu ne peux pas supprimer ton propre compte.")
    deleted = db.execute(delete(Interaction).where(Interaction.user_id == user_id)).rowcount
    for model in (Event, Favorite, Rating, VideoProgress):
        db.execute(delete(model).where(model.user_id == user_id))
    db.delete(user)
    db.commit()
    return {"deleted": user_id, "interactions_deleted": deleted}