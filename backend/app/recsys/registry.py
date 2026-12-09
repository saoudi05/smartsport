from .algorithms import (Hybrid, ItemCF, LsaEmbedding, Popularity, SemanticEmbedding,
                         TfidfCosine, UserCF)
from .base import Algorithm

ALGORITHMS: dict[str, Algorithm] = {
    a.id: a for a in (Popularity(), TfidfCosine(), LsaEmbedding(), SemanticEmbedding(),
                      ItemCF(), UserCF(), Hybrid())
}
DEFAULT_ACTIVE = "hybrid"


def get(algorithm_id: str) -> Algorithm | None:
    return ALGORITHMS.get(algorithm_id)