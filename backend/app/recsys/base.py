from dataclasses import dataclass, field

import numpy as np


@dataclass
class Param:
    key: str
    label: str
    default: float
    min: float
    max: float


@dataclass
class Scored:
    idx: int          # position du contenu dans le Dataset
    score: float
    reason: str


class Algorithm:
    """Interface commune : chaque moteur declare ses metadonnees et une methode rank()."""
    id = ""
    name = ""
    family = ""            # baseline | contenu | collaboratif | hybride
    needs_user = True      # False : ne depend pas de l'historique de l'utilisateur
    summary = ""
    steps: list[str] = []
    limits: list[str] = []
    params: list[Param] = []

    def available(self) -> tuple[bool, str]:
        return True, ""

    def rank(self, ds, u: int | None, params: dict, limit: int) -> list[Scored]:
        raise NotImplementedError


def top_k(scores: np.ndarray, excluded: np.ndarray | None, limit: int, strict: bool = True) -> list[int]:
    """Indices des meilleurs scores (strict : on ne garde que les scores > 0)."""
    s = scores.astype(float).copy()
    if excluded is not None:
        s[excluded] = -np.inf
    order = np.argsort(-s, kind="stable")[:limit]
    return [int(i) for i in order if np.isfinite(s[i]) and (s[i] > 0 or not strict)]