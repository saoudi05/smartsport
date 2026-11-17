from sqlalchemy import select
from sqlalchemy.orm import Session

from ..models import Category, Tag


def get_category(db: Session, name: str) -> Category:
    obj = db.scalar(select(Category).where(Category.name == name))
    if obj is None:
        obj = Category(name=name)
        db.add(obj)
        db.flush()
    return obj


def get_tags(db: Session, names: list[str]) -> list[Tag]:
    result, seen = [], set()
    for raw in names:
        name = raw.strip().lower()[:60]
        if not name or name in seen:
            continue
        seen.add(name)
        obj = db.scalar(select(Tag).where(Tag.name == name))
        if obj is None:
            obj = Tag(name=name)
            db.add(obj)
            db.flush()
        result.append(obj)
    return result