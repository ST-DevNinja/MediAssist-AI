"""Hospital and Department public/tenant directory endpoints."""

import uuid

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.models import Department, Hospital

router = APIRouter(prefix="/hospitals", tags=["Hospitals & Departments"])


class HospitalOut(BaseModel):
    id: uuid.UUID
    name: str
    slug: str
    city: str
    address: str | None = None
    phone: str | None = None
    emergency_phone: str


class DepartmentOut(BaseModel):
    id: uuid.UUID
    hospital_id: uuid.UUID
    name: str
    description: str | None = None


@router.get("", response_model=list[HospitalOut])
async def list_hospitals(db: AsyncSession = Depends(get_db)) -> list[HospitalOut]:
    """List all active hospitals in the network."""
    rows = (
        await db.execute(
            select(Hospital)
            .where(Hospital.is_active.is_(True), Hospital.deleted_at.is_(None))
            .order_by(Hospital.name)
        )
    ).scalars().all()
    return [
        HospitalOut(
            id=h.id,
            name=h.name,
            slug=h.slug,
            city=h.city,
            address=h.address,
            phone=h.phone,
            emergency_phone=h.emergency_phone,
        )
        for h in rows
    ]


@router.get("/{hospital_id}/departments", response_model=list[DepartmentOut])
async def list_hospital_departments(
    hospital_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
) -> list[DepartmentOut]:
    """List active clinical departments for a specific hospital."""
    hospital = (
        await db.execute(select(Hospital.id).where(Hospital.id == hospital_id))
    ).scalar_one_or_none()
    if hospital is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hospital not found.")

    rows = (
        await db.execute(
            select(Department)
            .where(Department.hospital_id == hospital_id, Department.is_active.is_(True))
            .order_by(Department.name)
        )
    ).scalars().all()
    return [
        DepartmentOut(
            id=d.id,
            hospital_id=d.hospital_id,
            name=d.name,
            description=d.description,
        )
        for d in rows
    ]
