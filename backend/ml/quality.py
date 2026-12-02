"""Image Quality Assessment (IQA) for ocular fundus images.

Computes:
- Sharpness (variance of Laplacian)
- Illumination (mean luminance)
- Contrast (standard deviation of pixel intensities)
- Artifact detection (extreme saturation, severe borders, excessive blur)
"""
import base64
import io
import cv2
import numpy as np
from PIL import Image
from backend.schemas.analysis import QualityAssessment


def assess_image_quality(image_np: np.ndarray, thumbnail_size: tuple = (160, 160)) -> QualityAssessment:
    """Assess ocular fundus image quality based on objective heuristics.

    Args:
        image_np: RGB image array of shape (H, W, 3) with values in [0, 255].
        thumbnail_size: Target size for thumbnail generation.

    Returns:
        QualityAssessment schema populated with metrics and pass/fail status.
    """
    if len(image_np.shape) == 2:
        gray = image_np
        rgb = cv2.cvtColor(image_np, cv2.COLOR_GRAY2RGB)
    else:
        gray = cv2.cvtColor(image_np, cv2.COLOR_RGB2GRAY)
        rgb = image_np

    # 1. Sharpness: Variance of Laplacian
    laplacian_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    if laplacian_var >= 100.0:
        sharpness_status = "Optimal"
    elif laplacian_var >= 40.0:
        sharpness_status = "Acceptable"
    else:
        sharpness_status = "Blurry"

    # 2. Illumination: Mean pixel intensity
    mean_val = float(np.mean(gray))
    if 45.0 <= mean_val <= 210.0:
        illumination_status = "Optimal"
    elif mean_val < 45.0:
        illumination_status = "Underexposed / Low"
    else:
        illumination_status = "Overexposed"

    # 3. Contrast: Standard deviation of pixel intensities
    std_val = float(np.std(gray))
    if std_val >= 35.0:
        contrast_status = "Good"
    elif std_val >= 20.0:
        contrast_status = "Acceptable"
    else:
        contrast_status = "Low"

    # 4. Artifacts check
    reasons = []
    # Check for severe clipping (over-saturation)
    high_pixels = np.mean(gray > 250)
    # Check for blank / excessive darkness
    low_pixels = np.mean(gray < 10)

    artifacts_list = []
    if high_pixels > 0.25:
        artifacts_list.append("High glare/flash reflections detected")
    if low_pixels > 0.65:
        artifacts_list.append("Excessive dark border occlusion")
    if sharpness_status == "Blurry":
        artifacts_list.append("Motion blur or out-of-focus capture")

    if not artifacts_list:
        artifacts_str = "None detected (Clean capture)"
    else:
        artifacts_str = ", ".join(artifacts_list)

    # Pass / Fail criteria
    passed = True
    if laplacian_var < 25.0:
        passed = False
        reasons.append("Image is severely blurred (Laplacian variance < 25)")
    if mean_val < 25.0:
        passed = False
        reasons.append("Image is severely underexposed (Mean brightness < 25)")
    if mean_val > 235.0:
        passed = False
        reasons.append("Image is washed out / overexposed (Mean brightness > 235)")

    # Generate thumbnail base64
    thumb_pil = Image.fromarray(rgb).resize(thumbnail_size, Image.Resampling.LANCZOS)
    buf = io.BytesIO()
    thumb_pil.save(buf, format="JPEG", quality=85)
    thumb_b64 = f"data:image/jpeg;base64,{base64.b64encode(buf.getvalue()).decode('utf-8')}"

    return QualityAssessment(
        passed=passed,
        sharpness=round(laplacian_var, 2),
        sharpness_status=sharpness_status,
        illumination=round(mean_val, 2),
        illumination_status=illumination_status,
        contrast=round(std_val, 2),
        contrast_status=contrast_status,
        artifacts=artifacts_str,
        reasons=reasons,
        thumbnail_b64=thumb_b64,
    )
