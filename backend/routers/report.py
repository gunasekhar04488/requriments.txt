"""FastAPI router for generating and downloading clinical PDF reports."""
from fastapi import APIRouter, HTTPException, Depends
from fastapi.responses import Response
from sqlalchemy.orm import Session

from backend.db.database import get_db
from backend.db.models import AnalysisRecord
from backend.schemas.analysis import AnalysisResponse
from backend.utils.report_gen import generate_pdf_report
from backend.auth import require_session

router = APIRouter(prefix="/api", tags=["Report"], dependencies=[Depends(require_session)])


@router.get("/report/{analysis_id}.pdf")
def download_pdf_report(analysis_id: str, db: Session = Depends(get_db)):
    """Generate and return a comprehensive explainable screening PDF report."""
    record = db.query(AnalysisRecord).filter(AnalysisRecord.id == analysis_id).first()
    if not record:
        raise HTTPException(status_code=404, detail="Analysis record not found.")

    try:
        payload = record.get_full_payload()
        analysis_obj = AnalysisResponse(**payload)
        pdf_bytes = generate_pdf_report(analysis_obj)
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Failed to generate PDF report: {str(e)}"
        )

    client_safe = "".join([c if c.isalnum() else "_" for c in (record.client_name or "Patient")])
    safe_filename = f"EMETS_Report_{client_safe}_{record.predicted_class}.pdf"

    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f"attachment; filename=\"{safe_filename}\"",
            "Cache-Control": "no-cache"
        }
    )
