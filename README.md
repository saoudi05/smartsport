# SmartSport

Plateforme de recommandation de contenus sportifs : vidéos, exercices, programmes et articles.
Projet universitaire du module « Systèmes de recommandation ».

**Technologies** : Angular 21, FastAPI, PostgreSQL 16, scikit-learn, Docker.

## Fonctionnalités

**Utilisateur**
- Inscription, connexion, étape « Mes goûts » pour démarrer sans historique
- Catalogue avec filtres (sport, niveau, durée, type), recherche et tri
- Lecture des vidéos avec reprise, favoris, notes
- Recommandations personnalisées, avec une explication sous chaque contenu

**Administrateur**
- Tableau de bord, gestion des contenus et des utilisateurs
- Choix du moteur de recommandation actif et prévisualisation pour un utilisateur
- Journal des interactions, carte des passages regardés, export JSON par période
- Segmentation K-Means et évaluation comparée des moteurs

## Installation

Il faut [Docker Desktop](https://www.docker.com/products/docker-desktop/) et une connexion internet.

1. Copier `.env.example` en `.env`, puis changer les mots de passe, `JWT_SECRET`, `ADMIN_EMAIL` et `ADMIN_PASSWORD`.
2. Démarrer :

```bash
docker compose up -d --build
```

3. Première utilisation, créer l'administrateur et les contenus :

```bash
docker compose exec backend python -m app.create_admin
docker compose exec backend python -m app.scripts.seed_content
docker compose exec backend python -m app.scripts.import_exercises
```

4. Facultatif, importer des vidéos YouTube (demande `YOUTUBE_API_KEY` dans `.env`) :

```bash
docker compose exec backend python -m app.scripts.import_youtube --mode all --per-query 3
docker compose exec backend python -m app.scripts.check_videos --unpublish
```

5. Facultatif, créer 600 utilisateurs synthétiques pour la démonstration :

```bash
docker compose exec backend python -m app.scripts.generate_interactions --users 600
```

| Adresse | Contenu |
|---|---|
| http://localhost:4200 | Application |
| http://localhost:8000/docs | Documentation de l'API (Swagger) |
| http://localhost:8000/health | État de l'API et de la base |

Arrêter : `docker compose down`. Les données restent dans le volume `pgdata`.
Attention : `docker compose down -v` efface toute la base.

## Moteurs de recommandation

| Moteur | Famille | Principe |
|---|---|---|
| Populaires | Référence | Contenus consultés par le plus d'utilisateurs |
| TF-IDF + cosinus | Contenu | Similarité des textes (titre, description, sport, tags) |
| Embeddings latents (LSA) | Contenu | TF-IDF réduit par SVD, puis cosinus |
| Item-item | Collaboratif | Contenus aimés par les mêmes personnes |
| Utilisateur-utilisateur | Collaboratif | Contenus aimés par des profils proches |
| Factorisation matricielle | Collaboratif | Facteurs latents par SVD |
| K-Means | Collaboratif | Contenus appréciés dans le segment de l'utilisateur |
| Hybride | Hybride | Contenu + collaboratif, poids adapté à l'historique |
| Hybride automatique | Hybride | Teste plusieurs moteurs sur l'historique de l'utilisateur et garde le meilleur |

Sans historique suffisant, l'utilisateur reçoit les contenus populaires.

### Score d'intérêt

| Interaction | Poids |
|---|---|
| Clic | 1 |
| Vue (50 % ou plus) | 2 |
| Terminé (90 % ou plus) | 3 |
| Favori | 4 |
| Note de 4 ou 5 / 3 / 1 ou 2 | +5 / +1 / −2 |
| Mes goûts : j'aime / bof / pas pour moi | +4 / +0,5 / −2 |

La somme est limitée à 10, puis ramenée entre 0 et 1.

## Évaluation

Page **Admin → Évaluation**. Pour chaque utilisateur, une partie des contenus appréciés est cachée ;
on mesure si chaque moteur les retrouve dans ses K premières propositions.
Mesures : précision, rappel, hit rate, NDCG et couverture, avec un intervalle de confiance à 95 %.

## Données

- **Réelles** : interactions des utilisateurs de la plateforme. C'est la source par défaut.
- **Synthétiques** : comptes `@synth-smartsport.com` créés par un générateur, à partir de profils types.
- Exercices : [free-exercise-db](https://github.com/yuhonas/free-exercise-db). Articles et programmes : écrits pour le projet.
- Vidéos : lues dans le lecteur YouTube intégré. Aucune vidéo n'est copiée.

## Limites

- Les données synthétiques vérifient la cohérence du code. Elles ne prouvent pas la qualité des recommandations pour de vrais utilisateurs.
- Avec peu d'utilisateurs réels, le filtrage collaboratif et les segments sont instables.
- La matrice est recalculée à chaque demande : adapté à une démonstration, pas à un très grand nombre d'utilisateurs.
- Une vidéo peut être retirée ou bloquée par son auteur : relancer `check_videos` de temps en temps.
- Les conseils sportifs ne remplacent pas l'avis d'un professionnel de santé.

## Structure

```
backend/app/api/       routes de l'API
backend/app/recsys/    moteurs, segmentation, évaluation
backend/app/models/    tables de la base
backend/app/scripts/   import et génération des données
backend/alembic/       migrations
frontend/frontend/     application Angular
data/                  fichiers produits par le générateur
```

## Développement

Pour modifier le frontend avec rechargement automatique :

```bash
docker compose stop frontend
cd frontend/frontend
npm install
npm start
```

Le backend se recharge seul quand un fichier de `backend/app` change.