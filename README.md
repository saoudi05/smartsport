# SmartSport

Plateforme de recommandation sportive (Angular + FastAPI + PostgreSQL + Docker).

## Demarrage

```bash
cp .env.example .env      # puis modifie les mots de passe
docker compose up --build
```

- API : http://localhost:8000
- Documentation Swagger : http://localhost:8000/docs
- Test : http://localhost:8000/health

## Structure

- `backend/` API FastAPI (+ module `app/recsys/` pour les algorithmes)
- `frontend/` application Angular
- `scripts/` import YouTube, generation des donnees
- `notebooks/` exploration et evaluation
- `data/` jeux de donnees
