"""Separate FAISS + SentenceTransformers (all-MiniLM-L6-v2) RAG service."""

import json
import os
from pathlib import Path
from typing import Any

# Prevent Windows OpenMP runtime abort when both faiss-cpu and torch load in the same process
os.environ.setdefault("KMP_DUPLICATE_LIB_OK", "TRUE")

import faiss
import numpy as np

from app.core.config import settings
from app.core.logging import logger

_EMBEDDING_MODEL: Any = None


def _get_embedding_model() -> Any:
    """Lazy-load SentenceTransformers all-MiniLM-L6-v2 once per process."""
    global _EMBEDDING_MODEL
    if _EMBEDDING_MODEL is None:
        from sentence_transformers import SentenceTransformer

        logger.info(f"Loading embedding model: {settings.EMBEDDING_MODEL_NAME}")
        _EMBEDDING_MODEL = SentenceTransformer(settings.EMBEDDING_MODEL_NAME)
    return _EMBEDDING_MODEL


def encode_texts(texts: list[str]) -> np.ndarray:
    """Encode texts into L2-normalized float32 embeddings for cosine similarity via IndexFlatIP."""
    model = _get_embedding_model()
    vectors = model.encode(texts, normalize_embeddings=True, convert_to_numpy=True)
    return np.asarray(vectors, dtype=np.float32)


def chunk_text(text: str, chunk_size: int = 500, overlap: int = 80) -> list[str]:
    """Split document text into overlapping character chunks."""
    cleaned = " ".join(text.split())
    if not cleaned:
        return []
    chunks: list[str] = []
    start = 0
    while start < len(cleaned):
        end = min(start + chunk_size, len(cleaned))
        chunks.append(cleaned[start:end])
        if end == len(cleaned):
            break
        start = max(0, end - overlap)
    return chunks


def _index_paths(hospital_id: str) -> tuple[Path, Path]:
    base_dir = Path(settings.FAISS_INDEX_DIR)
    base_dir.mkdir(parents=True, exist_ok=True)
    return base_dir / f"{hospital_id}.index", base_dir / f"{hospital_id}.meta.json"


def index_document_chunks(
    hospital_id: str,
    doc_title: str,
    chunks: list[str],
) -> int:
    """Embed chunks with all-MiniLM-L6-v2 and append to tenant's separate FAISS index."""
    if not chunks:
        return 0

    vectors = encode_texts(chunks)
    dim = vectors.shape[1]
    index_path, meta_path = _index_paths(hospital_id)

    if index_path.exists() and meta_path.exists():
        index = faiss.read_index(str(index_path))
        metadata = json.loads(meta_path.read_text(encoding="utf-8"))
    else:
        index = faiss.IndexFlatIP(dim)
        metadata = []

    index.add(vectors)
    for idx, chunk in enumerate(chunks):
        metadata.append({"doc": doc_title, "chunk_index": idx, "text": chunk})

    faiss.write_index(index, str(index_path))
    meta_path.write_text(json.dumps(metadata, ensure_ascii=False, indent=2), encoding="utf-8")
    return len(chunks)


def search_hospital_kb(
    hospital_id: str,
    query: str,
    top_k: int = 3,
    min_score: float = 0.25,
) -> list[dict[str, Any]]:
    """Query the hospital's separate FAISS index for grounded clinical passages."""
    index_path, meta_path = _index_paths(hospital_id)
    if not index_path.exists() or not meta_path.exists():
        return []

    index = faiss.read_index(str(index_path))
    if index.ntotal == 0:
        return []

    metadata = json.loads(meta_path.read_text(encoding="utf-8"))
    q_vec = encode_texts([query])
    scores, indices = index.search(q_vec, min(top_k, index.ntotal))

    hits: list[dict[str, Any]] = []
    for score, idx in zip(scores[0], indices[0], strict=False):
        if idx < 0 or idx >= len(metadata):
            continue
        conf = float(score)
        if conf < min_score:
            continue
        entry = metadata[idx]
        hits.append(
            {
                "doc": entry["doc"],
                "section": f"Chunk {entry['chunk_index'] + 1}",
                "text": entry["text"],
                "confidence": round(conf, 3),
            }
        )
    return hits
