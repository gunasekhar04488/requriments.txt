"""Unit tests for EMETS ML pipeline: Quality Assessment, Preprocessing, Classification, and API."""
import os
import sys

os.environ["DISABLE_SQLALCHEMY_CEXT"] = "1"

# Ensure root EMETS folder is on Python path
CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(os.path.dirname(CURRENT_DIR))
if PROJECT_ROOT not in sys.path:
    sys.path.insert(0, PROJECT_ROOT)

import io
import numpy as np
import torch
import torch.nn as nn
from PIL import Image
import pytest
from fastapi.testclient import TestClient

from backend.main import app
from backend.ml.quality import assess_image_quality
from backend.ml.preprocessing import preprocess_fundus_image
from backend.ml.pipeline import run_screening_pipeline
from backend.ml import pipeline as pipeline_module
from backend.ml.localization import localize_tumor
from backend.ml import classifier
from backend.routers import analyze as analyze_router

client = TestClient(app)


def create_synthetic_fundus_image(width=400, height=400, with_lesion=True) -> bytes:
    """Generates a synthetic fundus-like image for automated testing."""
    img = np.zeros((height, width, 3), dtype=np.uint8)
    cy, cx = height // 2, width // 2
    r = min(height, width) // 2 - 10

    y, x = np.ogrid[:height, :width]
    mask = (x - cx)**2 + (y - cy)**2 <= r**2

    # Retinal coloration: reddish-orange
    img[mask] = [190, 80, 45]

    # Add optic disc (bright yellowish circle on the nasal side)
    disc_mask = (x - (cx - 70))**2 + (y - cy)**2 <= 24**2
    img[disc_mask & mask] = [245, 220, 160]

    # Add optional whitish-yellow tumor lesion on temporal side
    if with_lesion:
        tumor_mask = (x - (cx + 65))**2 + (y - (cy - 40))**2 <= 28**2
        img[tumor_mask & mask] = [235, 230, 210]

    pil_img = Image.fromarray(img)
    buf = io.BytesIO()
    pil_img.save(buf, format="JPEG", quality=90)
    return buf.getvalue()


def test_health_check():
    """Verify backend health endpoint responds with 200 OK."""
    response = client.get("/api/health")
    assert response.status_code == 200
    data = response.json()
    assert data["status"] == "healthy"
    assert data["model"] == "EfficientNet-B0"


def test_quality_assessment():
    """Test image quality assessment metrics and pass/fail logic."""
    raw_bytes = create_synthetic_fundus_image()
    img_np = np.array(Image.open(io.BytesIO(raw_bytes)).convert("RGB"))

    qa = assess_image_quality(img_np)
    assert qa.sharpness >= 0.0
    assert qa.illumination >= 0.0
    assert qa.contrast >= 0.0
    assert qa.thumbnail_b64.startswith("data:image/jpeg;base64,")


def test_preprocessing():
    """Test resizing to 224x224, tensor output, and checklist metadata."""
    raw_bytes = create_synthetic_fundus_image()
    img_np = np.array(Image.open(io.BytesIO(raw_bytes)).convert("RGB"))

    tensor, rgb_224, info = preprocess_fundus_image(img_np)
    assert tensor.shape == (1, 3, 224, 224)
    assert rgb_224.shape == (224, 224, 3)
    assert len(info.steps) == 4
    assert info.steps[0].status == "Completed"


def test_classifier_uses_training_class_order_and_model_probabilities(monkeypatch):
    class FixedLogitModel(nn.Module):
        def forward(self, tensor):
            return torch.tensor([[0.0, 0.0, 6.0, 0.0]]).repeat(tensor.size(0), 1)

    monkeypatch.setattr(classifier, "get_model", lambda: (FixedLogitModel(), False))
    result, _, _ = classifier.classify_with_uncertainty(torch.zeros(1, 3, 224, 224), mc_passes=2)

    assert classifier.CLASSES == ["Normal", "Other", "Retinoblastoma", "Uveal Melanoma"]
    assert result.predicted_class == "Retinoblastoma"
    assert result.probabilities[2].class_name == "Retinoblastoma"
    assert result.probabilities[2].probability > 0.98


def test_classifier_rejects_demo_model(monkeypatch):
    monkeypatch.setattr(classifier, "get_model", lambda: (nn.Identity(), True))

    with pytest.raises(classifier.ClassifierUnavailableError, match="trained EMETS classifier checkpoint"):
        classifier.classify_with_uncertainty(torch.zeros(1, 3, 224, 224), mc_passes=1)


def test_classifier_rejects_incompatible_checkpoint(tmp_path, monkeypatch):
    class MinimalModel(nn.Module):
        def __init__(self):
            super().__init__()
            self.classifier = nn.Sequential(nn.Dropout(), nn.Linear(2, 4))

    monkeypatch.setattr(classifier, "efficientnet_b0", lambda weights: MinimalModel())
    monkeypatch.setattr(classifier, "_MODEL", None)
    monkeypatch.setattr(classifier, "_MODEL_PATH", None)
    checkpoint_path = tmp_path / "incompatible.pt"
    torch.save({}, checkpoint_path)

    with pytest.raises(RuntimeError, match="incompatible with the expected"):
        classifier.get_model(str(checkpoint_path))


def test_other_prediction_does_not_claim_tumor_localization():
    image = np.zeros((224, 224, 3), dtype=np.uint8)
    result = localize_tumor(np.zeros((224, 224), dtype=np.float32), image, "Other")

    assert result.has_tumor is False
    assert result.bbox is None
    assert result.tumor_area_percentage == 0.0
    assert "not a tumor diagnosis" in result.notes


def test_pipeline_rejects_ungradable_image_before_classification():
    black_image = Image.new("RGB", (224, 224), color="black")
    image_bytes = io.BytesIO()
    black_image.save(image_bytes, format="JPEG")

    with pytest.raises(pipeline_module.ImageQualityError, match="Image quality check failed"):
        run_screening_pipeline(image_bytes.getvalue(), "black.jpg")


def test_api_reports_unavailable_classifier(monkeypatch):
    def raise_classifier_unavailable(**kwargs):
        raise classifier.ClassifierUnavailableError("No trained checkpoint.")

    monkeypatch.setattr(analyze_router, "run_screening_pipeline", raise_classifier_unavailable)
    raw_bytes = create_synthetic_fundus_image()
    response = client.post(
        "/api/analyze",
        files={"file": ("test_fundus.jpg", raw_bytes, "image/jpeg")},
    )

    assert response.status_code == 503
    assert response.json()["detail"] == "No trained checkpoint."


def test_full_screening_pipeline():
    """Test end-to-end pipeline execution and JSON response structure."""
    raw_bytes = create_synthetic_fundus_image()
    response = run_screening_pipeline(raw_bytes, "test_fundus.jpg", eye_side="OD")

    assert response.id is not None
    assert response.classification.predicted_class in ["Normal", "Retinoblastoma", "Uveal Melanoma", "Other"]
    assert 0.0 <= response.classification.confidence <= 1.0
    assert 0.0 <= response.uncertainty.uncertainty_percentage <= 100.0
    assert response.uncertainty.prediction_stability in ["Stable", "Unstable"]
    assert response.explainability.gradcam_b64.startswith("data:image/png;base64,")
    assert len(response.five_step_flow) == 5
    assert response.treatment.disease_name != ""


def test_api_analyze_endpoint():
    """Test POST /api/analyze endpoint with simulated fundus upload."""
    raw_bytes = create_synthetic_fundus_image()
    files = {"file": ("test_fundus.jpg", raw_bytes, "image/jpeg")}
    data = {"eye_side": "OD"}

    res = client.post("/api/analyze", files=files, data=data)
    assert res.status_code == 200
    res_json = res.json()
    assert "classification" in res_json
    assert "localization" in res_json
    assert "explainability" in res_json
    assert "treatment" in res_json

    analysis_id = res_json["id"]

    # Test history endpoint
    hist_res = client.get("/api/history")
    assert hist_res.status_code == 200
    assert any(item["id"] == analysis_id for item in hist_res.json())

    # Test PDF generation endpoint
    pdf_res = client.get(f"/api/report/{analysis_id}.pdf")
    assert pdf_res.status_code == 200
    assert pdf_res.headers["content-type"] == "application/pdf"
    assert len(pdf_res.content) > 1000
