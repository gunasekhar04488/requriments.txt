"""FastAPI router for fundus image analysis."""
import os
import json
from fastapi import APIRouter, UploadFile, File, Form, HTTPException, Depends
from sqlalchemy.orm import Session

from backend.db.database import get_db
from backend.db.models import AnalysisRecord
from backend.schemas.analysis import AnalysisResponse
from backend.ml.classifier import ClassifierUnavailableError
from backend.ml.pipeline import ImageQualityError, run_screening_pipeline
from backend.auth import require_session

router = APIRouter(prefix="/api", tags=["Analysis"], dependencies=[Depends(require_session)])

ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png"}
MAX_FILE_SIZE = 25 * 1024 * 1024  # 25 MB


@router.post("/analyze", response_model=AnalysisResponse)
async def analyze_image(
    file: UploadFile = File(...),
    eye_side: str = Form(default="OD"),
    client_name: str = Form(default="Anonymous Patient"),
    age: int | None = Form(default=None, ge=0, le=120),
    gender: str | None = Form(default=None),
    db: Session = Depends(get_db)
):
    """Screen an uploaded fundus image and return model scores and review aids."""
    filename = file.filename or "upload.jpg"

    # 1. Validate file extension
    ext = os.path.splitext(filename)[1].lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"Invalid file type '{ext}'. Please upload a valid ocular fundus photograph (JPG or PNG)."
        )

    # 2. Read and validate binary size
    contents = await file.read()
    if len(contents) > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=400,
            detail=f"File exceeds maximum allowed size of 25MB (received {round(len(contents)/(1024*1024), 1)}MB)."
        )

    if len(contents) < 100:
        raise HTTPException(
            status_code=400,
            detail="File appears empty or corrupted. Please provide a valid fundus image."
        )

    if gender not in {None, "Female", "Male", "Other", "Prefer not to say"}:
        raise HTTPException(status_code=400, detail="Please select a valid gender option.")

    # 3. Execute ML Screening Pipeline with client name
    try:
        response = run_screening_pipeline(
            image_bytes=contents,
            filename=filename,
            eye_side=eye_side,
            client_name=client_name.strip() or "Anonymous Patient",
            age=age,
            gender=gender
        )
    except ImageQualityError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except ClassifierUnavailableError as e:
        raise HTTPException(status_code=503, detail=str(e))
    except Exception as e:
        raise HTTPException(
            status_code=500,
            detail=f"Error executing ML screening pipeline: {str(e)}"
        )

    # 4. Save to Database
    try:
        record = AnalysisRecord(
            id=response.id,
            client_name=response.client_name,
            filename=response.filename,
            predicted_class=response.classification.predicted_class,
            confidence=response.classification.confidence,
            uncertainty=response.uncertainty.uncertainty_percentage,
            quality_passed=response.quality.passed,
            resolution=response.resolution,
            thumbnail_b64=response.quality.thumbnail_b64,
            payload_json=json.dumps(response.model_dump())
        )
        db.add(record)
        db.commit()
    except Exception as e:
        db.rollback()
        print(f"Warning: Failed to persist record to SQLite ({e})")

    # 5. Save uploaded raw image copy to uploads folder
    try:
        base_dir = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
        upload_path = os.path.join(base_dir, "uploads", f"{response.id}_{filename}")
        with open(upload_path, "wb") as f:
            f.write(contents)
    except Exception as e:
        print(f"Warning: Failed to write upload to disk ({e})")

    return response
