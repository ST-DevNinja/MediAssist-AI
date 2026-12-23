"""Index hospital knowledge base seed files into separate FAISS index and sync PostgreSQL."""

import asyncio
import sys
import uuid
from pathlib import Path

from sqlalchemy import select

ROOT_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT_DIR / "backend"))

from app.core.config import settings
from app.core.database import async_session_maker, engine
from app.models import DocumentCategory, IngestionStatus, UploadedDocument
from app.services.rag_service import chunk_text, index_document_chunks


async def seed_faiss_kb() -> None:
    kb_dir = ROOT_DIR / "data" / "kb_seed"
    hospital_id = settings.DEFAULT_HOSPITAL_ID
    hosp_uuid = uuid.UUID(hospital_id)

    # Reset existing index files for clean deterministic seed
    index_file = Path(settings.FAISS_INDEX_DIR) / f"{hospital_id}.index"
    meta_file = Path(settings.FAISS_INDEX_DIR) / f"{hospital_id}.meta.json"
    if index_file.exists():
        index_file.unlink()
    if meta_file.exists():
        meta_file.unlink()

    files = sorted(kb_dir.glob("*.md"))
    total_chunks = 0

    async with async_session_maker() as session:
        for fpath in files:
            content = fpath.read_text(encoding="utf-8")
            title = fpath.stem.replace("_", " ").title()
            chunks = chunk_text(content)
            count = index_document_chunks(hospital_id, title, chunks)
            total_chunks += count

            existing = (
                await session.execute(
                    select(UploadedDocument).where(
                        UploadedDocument.hospital_id == hosp_uuid,
                        UploadedDocument.file_name == fpath.name,
                    )
                )
            ).scalar_one_or_none()

            if existing is None:
                session.add(
                    UploadedDocument(
                        hospital_id=hosp_uuid,
                        title=title,
                        file_name=fpath.name,
                        file_path=str(fpath),
                        mime_type="text/markdown",
                        file_size_bytes=fpath.stat().st_size,
                        category=DocumentCategory.KNOWLEDGE_BASE,
                        ingestion_status=IngestionStatus.INDEXED,
                        faiss_index_name=f"{hospital_id}.index",
                        chunk_count=count,
                    )
                )
            else:
                existing.chunk_count = count
                existing.ingestion_status = IngestionStatus.INDEXED
                existing.faiss_index_name = f"{hospital_id}.index"

        await session.commit()

    print(f"[SUCCESS] Indexed {len(files)} KB docs ({total_chunks} chunks) into FAISS for {hospital_id}.")


async def _run() -> None:
    try:
        await seed_faiss_kb()
    finally:
        await engine.dispose()


if __name__ == "__main__":
    asyncio.run(_run())
