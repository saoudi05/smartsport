from .algorithms import (Hybrid, HybridAuto, ItemCF, LsaEmbedding, MatrixFactorization,
                         Popularity, TfidfCosine, UserCF)
from .base import Algorithm
from .segments import SegmentPopularity

ALGORITHMS: dict[str, Algorithm] = {
    a.id: a for a in (Popularity(), TfidfCosine(), LsaEmbedding(), ItemCF(), UserCF(),
                      MatrixFactorization(), SegmentPopularity(), Hybrid(), HybridAuto())
}
DEFAULT_ACTIVE = "hybrid_auto"


def get(algorithm_id: str) -> Algorithm | None:
    return ALGORITHMS.get(algorithm_id)