"""Cree (ou promeut) le compte admin a partir de ADMIN_EMAIL / ADMIN_PASSWORD du .env.
Usage : python -m app.create_admin
"""
from sqlalchemy import select

from .config import settings
from .database import SessionLocal
from .models import User
from .security import hash_password


def run() -> None:
    if not settings.admin_email or not settings.admin_password:
        raise SystemExit("Renseigne ADMIN_EMAIL et ADMIN_PASSWORD dans .env")
    email = settings.admin_email.lower()
    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == email))
        if user is None:
            db.add(User(email=email, password_hash=hash_password(settings.admin_password),
                        name="Admin", role="admin"))
            print(f"Admin cree : {email}")
        else:
            user.role = "admin"
            print(f"Utilisateur existant promu admin : {email}")
        db.commit()


if __name__ == "__main__":
    run()