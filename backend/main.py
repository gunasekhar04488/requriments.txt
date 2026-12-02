"""EMETS: Explainable Medical Tumor Screening System - Backend Service."""
import os
from pathlib import Path
# Ensure pure Python SQLAlchemy execution on Windows
os.environ["DISABLE_SQLALCHEMY_CEXT"] = "1"


def _load_project_env() -> None:
    """Load simple KEY=VALUE settings from the project .env without overriding the OS environment."""
    env_path = Path(__file__).resolve().parent.parent / ".env"
    if not env_path.is_file():
        return
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#"):
            continue
        if line.startswith("export "):
            line = line[7:].lstrip()
        key, separator, value = line.partition("=")
        key = key.strip()
        value = value.strip()
        if not separator or not key or key in os.environ:
            continue
        if len(value) >= 2 and value[0] == value[-1] and value[0] in {"'", '"'}:
            value = value[1:-1]
        os.environ[key] = value


_load_project_env()

BACKEND_HOST = os.getenv("BACKEND_HOST", "0.0.0.0")
BACKEND_PORT = int(os.getenv("BACKEND_PORT", "8000"))

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import JSONResponse

from backend.db.database import engine, Base, ensure_auth_schema
from backend.routers import history, report
from backend.auth import router as auth_router, is_session_valid, require_session

# Keep account and recovery APIs available even if Windows blocks the PyTorch
# runtime DLL. The analysis route remains disabled until the model runtime loads.
_model_load_error = None
try:
    from backend.routers import analyze
    from backend.ml.classifier import get_model
except OSError as exc:
    analyze = None
    get_model = None
    _model_load_error = exc

# Initialize SQLite database tables
Base.metadata.create_all(bind=engine)
ensure_auth_schema()

app = FastAPI(
    title="EMETS – Eye Tumor Screening & Explainable Diagnosis API",
    description="Backend API for deep learning classification, Grad-CAM explainability, and clinical reporting.",
    version="1.0.0"
)

# CORS configuration to enable smooth local frontend development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount Routers
if analyze is not None:
    app.include_router(analyze.router)
else:
    from fastapi import Depends, HTTPException

    @app.post("/api/analyze", dependencies=[Depends(require_session)])
    async def analysis_unavailable():
        raise HTTPException(
            status_code=503,
            detail="The screening model is unavailable because its runtime could not be loaded. Check the backend startup log and Windows application-control policy.",
        )

app.include_router(history.router)
app.include_router(report.router)
app.include_router(auth_router)


@app.middleware("http")
async def protect_uploaded_images(request: Request, call_next):
    if request.url.path.startswith("/uploads/") and not is_session_valid(request):
        return JSONResponse(status_code=401, content={"detail": "Please sign in to view uploaded images."})
    return await call_next(request)

# Static file serving for uploads/results
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
uploads_dir = os.path.join(BASE_DIR, "uploads")
results_dir = os.path.join(BASE_DIR, "results")
os.makedirs(uploads_dir, exist_ok=True)
os.makedirs(results_dir, exist_ok=True)

app.mount("/uploads", StaticFiles(directory=uploads_dir), name="uploads")


@app.get("/api/health")
def health_check():
    """Health check endpoint to verify backend status."""
    if get_model is None:
        return {
            "status": "degraded",
            "service": "EMETS Backend API",
            "model": "EfficientNet-B0",
            "mode": "UNAVAILABLE",
            "detail": "Account services are available; the model runtime could not be loaded.",
            "classes": ["Normal", "Other", "Retinoblastoma", "Uveal Melanoma"],
        }
    try:
        _, is_demo = get_model()
    except OSError:
        return {
            "status": "degraded",
            "service": "EMETS Backend API",
            "model": "EfficientNet-B0",
            "mode": "UNAVAILABLE",
            "detail": "Account services are available; the model runtime could not be loaded.",
            "classes": ["Normal", "Other", "Retinoblastoma", "Uveal Melanoma"],
        }
    return {
        "status": "healthy",
        "service": "EMETS Backend API",
        "model": "EfficientNet-B0",
        "mode": "DEMO (ImageNet-pretrained)" if is_demo else "TRAINED",
        "classes": ["Normal", "Other", "Retinoblastoma", "Uveal Melanoma"]
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.main:app", host=BACKEND_HOST, port=BACKEND_PORT, reload=True)
