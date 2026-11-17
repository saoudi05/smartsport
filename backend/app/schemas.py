from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=64)
    name: str = Field(default="", max_length=120)
    level: Literal["beginner", "intermediate", "advanced"] | None = None
    goal: str | None = None
    preferred_sports: list[str] = []


class LoginIn(BaseModel):
    email: str
    password: str


class TokenOut(BaseModel):
    access_token: str
    token_type: str = "bearer"


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    name: str
    role: str
    level: str | None
    goal: str | None
    preferred_sports: list[str]


class ContentOut(BaseModel):
    id: int
    type: str
    title: str
    description: str
    sport: str
    level: str
    duration_sec: int
    category: str | None
    tags: list[str]
    video_url: str | None
    thumbnail_url: str | None
    language: str
    avg_rating: float | None
    ratings_count: int


class ContentPage(BaseModel):
    items: list[ContentOut]
    total: int
    page: int
    page_size: int


class InteractionIn(BaseModel):
    content_id: int
    type: Literal["click", "view", "complete"]
    watch_percent: float = Field(default=0, ge=0, le=100)


class ProgressIn(BaseModel):
    last_position_sec: int = Field(ge=0)
    percent: float = Field(ge=0, le=100)


class ProgressOut(BaseModel):
    content_id: int
    last_position_sec: int
    percent: float


class ContinueOut(BaseModel):
    content: ContentOut
    last_position_sec: int
    percent: float


class RatingIn(BaseModel):
    stars: int = Field(ge=1, le=5)