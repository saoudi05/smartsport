from datetime import datetime

from sqlalchemy import (JSON, DateTime, Float, ForeignKey, Index, Integer,
                        String, func)
from sqlalchemy.orm import Mapped, mapped_column

from ..database import Base


class Event(Base):
    """Evenement de lecture : play, playing, pause, seek, heartbeat, ..."""
    __tablename__ = "events"
    __table_args__ = (
        Index("ix_events_content_type", "content_id", "event_type"),
        Index("ix_events_user_time", "user_id", "occurred_at"),
        Index("ix_events_session_seq", "session_id", "sequence"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    event_id: Mapped[str] = mapped_column(String(36), unique=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    content_id: Mapped[int] = mapped_column(ForeignKey("contents.id", ondelete="CASCADE"))
    session_id: Mapped[str] = mapped_column(String(36))
    sequence: Mapped[int] = mapped_column(Integer, default=0)
    event_type: Mapped[str] = mapped_column(String(30))
    position_seconds: Mapped[float] = mapped_column(Float, default=0.0)
    payload: Mapped[dict] = mapped_column(JSON, default=dict)
    occurred_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class AppSetting(Base):
    """Reglages de l'application (algorithme actif, source de donnees, ...)."""
    __tablename__ = "app_settings"

    key: Mapped[str] = mapped_column(String(60), primary_key=True)
    value: Mapped[dict | list | str | int | float | bool | None] = mapped_column(JSON)