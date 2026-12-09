"""Source de donnees : donnees reelles, synthetiques (comptes @synth-smartsport.com) ou les deux."""
from sqlalchemy.orm import Session

from .models import AppSetting, User

SYNTH_SUFFIX = "@synth-smartsport.com"
DATA_SOURCES = ("real", "synthetic", "all")


def is_synthetic_email(email: str) -> bool:
    return email.lower().endswith(SYNTH_SUFFIX)


def user_condition(data: str):
    """Condition SQL sur User selon la source ; None = aucune restriction."""
    if data == "real":
        return ~User.email.like(f"%{SYNTH_SUFFIX}")
    if data == "synthetic":
        return User.email.like(f"%{SYNTH_SUFFIX}")
    return None


def get_setting(db: Session, key: str, default):
    row = db.get(AppSetting, key)
    return default if row is None else row.value


def set_setting(db: Session, key: str, value) -> None:
    row = db.get(AppSetting, key)
    if row is None:
        db.add(AppSetting(key=key, value=value))
    else:
        row.value = value
    db.commit()


def current_data_source(db: Session) -> str:
    value = get_setting(db, "data_source", "real")
    return value if value in DATA_SOURCES else "real"