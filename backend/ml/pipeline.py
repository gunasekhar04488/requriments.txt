"""Pipeline orchestrator for EMETS: end-to-end fundus image screening."""
import base64
import datetime
import io
import uuid
import numpy as np
from PIL import Image

from backend.schemas.analysis import AnalysisResponse, StepFlowItem
from backend.ml.quality import assess_image_quality
from backend.ml.preprocessing import preprocess_fundus_image
from backend.ml.classifier import CLASSES, classify_with_uncertainty, get_model
from backend.ml.gradcam import compute_gradcam_overlay
from backend.ml.localization import localize_tumor
from backend.ml.treatment import get_treatment_info

DISCLAIMER_TEXT = (
    "CLINICAL DISCLAIMER: EMETS is an investigational decision-support tool engineered for medical research "
    "and screening triage. All AI classifications, visual saliency maps, and localization regions must be "
    "independently validated by a board-certified ophthalmologist or ocular oncologist before determining medical diagnosis or surgical treatment."
)


class ImageQualityError(ValueError):
    """Raised when an image fails the minimum quality checks for screening."""


def run_screening_pipeline(
    image_bytes: bytes,
    filename: str,
    eye_side: str = "OD",
    client_name: str = "Anonymous Patient",
    age: int | None = None,
    gender: str | None = None,
) -> AnalysisResponse:
    """Executes the full 5-step explainable screening pipeline on an input fundus image.

    Args:
        image_bytes: Raw binary bytes of uploaded image.
        filename: Original file name.
        eye_side: "OD" (Right Eye) or "OS" (Left Eye).
        client_name: Patient / Client name.

    Returns:
        Full AnalysisResponse schema ready for dashboard rendering and PDF export.
    """
    analysis_id = str(uuid.uuid4())
    timestamp_str = datetime.datetime.now().strftime("%B %d, %Y - %I:%M %p")

    if not image_bytes:
        raise ValueError("Image payload is empty.")

    # 1. Load image into numpy array
    try:
        pil_img = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    except Exception as exc:
        raise ValueError("Image data is corrupted or not a valid supported format.") from exc

    orig_w, orig_h = pil_img.size
    resolution_str = f"{orig_w} × {orig_h} px"
    img_np = np.array(pil_img)

    # Encode original image to Base64 for rendering
    buf_orig = io.BytesIO()
    pil_img.save(buf_orig, format="JPEG", quality=90)
    orig_b64 = f"data:image/jpeg;base64,{base64.b64encode(buf_orig.getvalue()).decode('utf-8')}"

    # Step 1: Image Quality Assessment
    quality = assess_image_quality(img_np)
    if not quality.passed:
        reasons = "; ".join(quality.reasons) or "The image did not meet minimum quality requirements."
        raise ImageQualityError(f"Image quality check failed: {reasons}")

    # Step 2: Preprocessing
    tensor, rgb_224, preproc_info = preprocess_fundus_image(img_np)

    # Step 3: Classification & Monte Carlo Dropout Uncertainty
    model, is_demo = get_model()
    classification, uncertainty, logits = classify_with_uncertainty(tensor, mc_passes=20)

    # Step 4: Grad-CAM Explainability & High-Accuracy Localization
    pred_class_idx = CLASSES.index(classification.predicted_class)
    explainability, cam_map = compute_gradcam_overlay(
        model=model,
        tensor=tensor,
        rgb_224=rgb_224,
        target_class_idx=pred_class_idx,
        target_class_name=classification.predicted_class
    )

    localization = localize_tumor(
        cam_map=cam_map,
        rgb_224=rgb_224,
        predicted_class=classification.predicted_class,
        eye_side=eye_side
    )

    # Step 5: Non-prescriptive class context and review note
    treatment = get_treatment_info(classification.predicted_class)

    # 5-step pipeline audit trail
    five_step_flow = [
        StepFlowItem(
            step_number=1,
            name="Quality Check",
            summary=f"Sharpness: {quality.sharpness} ({quality.sharpness_status}), Brightness: {quality.illumination} ({quality.illumination_status}).",
            status="Passed" if quality.passed else "Warning"
        ),
        StepFlowItem(
            step_number=2,
            name="Preprocessing",
            summary="Lanczos resize to 224×224, ImageNet μ/σ normalization, and Gaussian noise suppression.",
            status="Completed"
        ),
        StepFlowItem(
            step_number=3,
            name="EfficientNet-B0",
            summary=f"The model assigned the {classification.predicted_class} class ({classification.confidence_percentage}% model score). This is not a diagnosis.",
            status="Completed"
        ),
        StepFlowItem(
            step_number=4,
            name="Attention Map & Grad-CAM",
            summary=f"Model attention was estimated around the {localization.quadrant} region; this is not a verified tumor boundary.",
            status="Completed"
        ),
        StepFlowItem(
            step_number=5,
            name="Confidence & Uncertainty",
            summary=f"Monte Carlo Dropout computed {uncertainty.uncertainty_percentage}% uncertainty ({uncertainty.prediction_stability}).",
            status="Completed"
        )
    ]

    return AnalysisResponse(
        id=analysis_id,
        timestamp=timestamp_str,
        client_name=client_name or "Anonymous Patient",
        age=age,
        gender=gender,
        filename=filename,
        resolution=resolution_str,
        original_image_b64=orig_b64,
        quality=quality,
        preprocessing=preproc_info,
        classification=classification,
        uncertainty=uncertainty,
        localization=localization,
        explainability=explainability,
        five_step_flow=five_step_flow,
        treatment=treatment,
        disclaimer=DISCLAIMER_TEXT
    )
