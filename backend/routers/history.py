"""FastAPI router for past analysis history and retrieval."""
from typing import List
from fastapi import APIRouter, HTTPException, Depends
from sqlalchemy.orm import Session

from backend.db.database import get_db
from backend.db.models import AnalysisRecord
from backend.schemas.analysis import HistoryItem, AnalysisResponse
from backend.auth import require_session

router = APIRouter(prefix="/api", tags=["History"], dependencies=[Depends(require_session)])


@router.get("/history", response_model=List[HistoryItem])
def get_history(limit: int = 50, db: Session = Depends(get_db)):
    """Retrieve historical fundus image screening analyses."""
    records = db.query(AnalysisRecord).order_by(AnalysisRecord.timestamp.desc()).limit(limit).all()
    return [
        HistoryItem(
            id=r.id,
            client_name=r.client_name or "Anonymous Patient",
            age=r.get_full_payload().get("age"),
            gender=r.get_full_payload().get("gender"),
            filename=r.filename,
            timestamp=r.timestamp.strftime("%b %d, %Y - %I:%M %p"),
            predicted_class=r.predicted_class,
            confidence=round(r.confidence * 100, 1),
            uncertainty=r.uncertainty,
            quality_passed=r.quality_passed,
            resolution=r.resolution,
            thumbnail_b64=r.thumbnail_b64,
        )
        for r in records
    ]


@router.get("/result/{analysis_id}", response_model=AnalysisResponse)
def get_result(analysis_id: str, db: Session = Depends(get_db)):
    """Retrieve complete analysis details for a previous screening."""
    record = db.query(AnalysisRecord).filter(AnalysisRecord.id == analysis_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Analysis record not found.")

    return record.get_full_payload()


@router.delete("/result/{analysis_id}")
def delete_result(analysis_id: str, db: Session = Depends(get_db)):
    """Delete an analysis record from database."""
    record = db.query(AnalysisRecord).filter(AnalysisRecord.id == analysis_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Analysis record not found.")

    db.delete(record)
    db.commit()
    return {"status": "success", "message": f"Deleted analysis {analysis_id}"}
