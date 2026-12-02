"""Estimate model-attention regions and map their approximate retinal quadrant."""
import base64
import io
import cv2
import numpy as np
from PIL import Image
from backend.schemas.analysis import LocalizationResult, BoundingBox


def _find_optic_disc(fundus_rgb: np.ndarray) -> tuple[int, int, int]:
    """Detects the approximate optic disc location (bright yellowish-orange circular region)."""
    h, w, _ = fundus_rgb.shape
    gray = cv2.cvtColor(fundus_rgb, cv2.COLOR_RGB2GRAY)
    
    # Optic disc is typically in the brightest 3% of the fundus
    blur = cv2.GaussianBlur(gray, (15, 15), 0)
    _, bright_thresh = cv2.threshold(blur, int(np.percentile(blur, 96)), 255, cv2.THRESH_BINARY)
    
    contours, _ = cv2.findContours(bright_thresh, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if contours:
        # Choose the contour closest to circular and reasonably sized
        valid_c = []
        for c in contours:
            area = cv2.contourArea(c)
            if (h * w * 0.005) < area < (h * w * 0.15):
                (x, y), radius = cv2.minEnclosingCircle(c)
                valid_c.append((area, int(x), int(y), int(radius)))
        if valid_c:
            valid_c.sort(key=lambda item: item[0], reverse=True)
            return valid_c[0][1], valid_c[0][2], valid_c[0][3]
            
    # Default fallback: nasal side
    return int(w * 0.35), int(h * 0.5), int(w * 0.08)


def localize_tumor(
    cam_map: np.ndarray,
    rgb_224: np.ndarray,
    predicted_class: str,
    eye_side: str = "OD"
) -> LocalizationResult:
    """Estimate a high-attention region using Grad-CAM and image contrast heuristics.

    Args:
        cam_map: 2D float array (224, 224) in range [0, 1].
        rgb_224: RGB image array of size 224x224.
        predicted_class: Predicted disease class ("Normal", "Retinoblastoma", etc.).
        eye_side: "OD" (Right Eye) or "OS" (Left Eye).

    Returns:
        LocalizationResult schema with precise bounding box, 2x zoom crop, and quadrant label.
    """
    if predicted_class in {"Normal", "Other"}:
        pil_orig = Image.fromarray(rgb_224)
        buf = io.BytesIO()
        pil_orig.save(buf, format="PNG")
        orig_b64 = f"data:image/png;base64,{base64.b64encode(buf.getvalue()).decode('utf-8')}"

        is_other = predicted_class == "Other"
        return LocalizationResult(
            has_tumor=False,
            quadrant=(
                "Not localized - Non-specific class"
                if is_other else "N/A - Normal Retinal Architecture"
            ),
            bbox=None,
            tumor_area_percentage=0.0,
            tumor_image_b64=orig_b64,
            zoomed_crop_b64=None,
            notes=(
                "The model assigned the non-specific 'Other' class. This is not a tumor diagnosis, "
                "and tumor localization is not supported for this class. Clinical review is required."
                if is_other else
                "The model assigned the Normal class. This screening result does not rule out disease; "
                "clinical review is required when symptoms or concerns are present."
            ),
            detection_method=(
                "No tumor localization for non-specific class"
                if is_other else "No tumor localization for Normal class"
            )
        )

    h, w, _ = rgb_224.shape
    disc_x, disc_y, disc_r = _find_optic_disc(rgb_224)

    # 1. Image features for anomaly detection (Retinoblastoma is bright/white, Melanoma is dark/pigmented)
    gray = cv2.cvtColor(rgb_224, cv2.COLOR_RGB2GRAY)
    lab = cv2.cvtColor(rgb_224, cv2.COLOR_RGB2LAB)
    l_chan, a_chan, b_chan = cv2.split(lab)

    # Circular mask for retinal fundus boundaries (ignoring outside dark borders)
    fundus_mask = np.zeros((h, w), dtype=np.uint8)
    cv2.circle(fundus_mask, (w // 2, h // 2), int(min(h, w) * 0.46), 255, -1)

    # Mask out the optic disc so it is never confused with a lesion
    optic_disc_mask = np.zeros((h, w), dtype=np.uint8)
    cv2.circle(optic_disc_mask, (disc_x, disc_y), int(disc_r * 1.3), 255, -1)

    # 2. Combined anomaly score: Grad-CAM Saliency + Color/Luminance Contrast
    norm_cam = cv2.normalize(cam_map, None, 0, 1, cv2.NORM_MINMAX)

    if predicted_class == "Retinoblastoma":
        # Retinoblastoma: bright nodular reflection, high L, distinct from background
        bg_median = np.median(l_chan[fundus_mask > 0])
        lesion_contrast = np.clip((l_chan.astype(float) - bg_median) / (255 - bg_median + 1e-5), 0, 1)
        # Suppress optic disc
        lesion_contrast[optic_disc_mask > 0] = 0
        fused_score = 0.55 * norm_cam + 0.45 * lesion_contrast
    elif predicted_class == "Uveal Melanoma":
        # Melanoma: dark elevated pigmented lesion, low L, elevated pigmentation
        bg_median = np.median(l_chan[fundus_mask > 0])
        lesion_contrast = np.clip((bg_median - l_chan.astype(float)) / (bg_median + 1e-5), 0, 1)
        fused_score = 0.60 * norm_cam + 0.40 * lesion_contrast
    else:
        # General pathology
        fused_score = norm_cam.copy()

    fused_score[fundus_mask == 0] = 0
    fused_score_norm = cv2.normalize(fused_score, None, 0, 255, cv2.NORM_MINMAX).astype(np.uint8)

    # 3. Dynamic multi-threshold search for the true lesion core
    # Use Otsu or high-percentile threshold on fundus region
    fundus_pixels = fused_score_norm[fundus_mask > 0]
    thresh_val = max(110, int(np.percentile(fundus_pixels, 82)))
    _, binary = cv2.threshold(fused_score_norm, thresh_val, 255, cv2.THRESH_BINARY)

    # Morphological cleaning
    kernel = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (7, 7))
    cleaned = cv2.morphologyEx(binary, cv2.MORPH_CLOSE, kernel)
    cleaned = cv2.morphologyEx(cleaned, cv2.MORPH_OPEN, kernel)

    contours, _ = cv2.findContours(cleaned, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

    best_bbox = None
    if contours:
        # Filter contours by size and choose the most prominent
        valid_contours = []
        for c in contours:
            area = cv2.contourArea(c)
            bx, by, bw, bh = cv2.boundingRect(c)
            # Must not be the whole image or a tiny speck
            if 36 < area < (h * w * 0.45):
                # Calculate mean saliency in contour
                mask_c = np.zeros((h, w), dtype=np.uint8)
                cv2.drawContours(mask_c, [c], -1, 255, -1)
                mean_saliency = cv2.mean(fused_score_norm, mask=mask_c)[0]
                valid_contours.append((mean_saliency, bx, by, bw, bh))

        if valid_contours:
            valid_contours.sort(key=lambda item: item[0], reverse=True)
            _, bx, by, bw, bh = valid_contours[0]
            best_bbox = (bx, by, bw, bh)

    if not best_bbox:
        # High confidence fallback: locate maximum point of activation
        min_val, max_val, min_loc, max_loc = cv2.minMaxLoc(fused_score_norm, mask=fundus_mask)
        cx, cy = max_loc
        box_w, box_h = 56, 56
        bx = max(8, cx - box_w // 2)
        by = max(8, cy - box_h // 2)
        best_bbox = (bx, by, box_w, box_h)

    x, y, w, h = best_bbox

    # Add gentle padding for viewing context
    pad = 5
    x = max(0, x - pad)
    y = max(0, y - pad)
    w = min(224 - x, w + 2 * pad)
    h = min(224 - y, h + 2 * pad)
    w = max(32, w)
    h = max(32, h)

    # 4. Approximate quadrant estimate
    cx = x + w / 2.0
    cy = y + h / 2.0

    # Vertical: Upper half vs Lower half
    v_quad = "Superior" if cy < 112 else "Inferior"

    # Horizontal: Temporal vs Nasal relative to eye laterality
    # In standard fundus photography:
    # - OD (Right Eye): Disc is Nasal (Left), Macula/Lesion is Temporal (Right)
    # - OS (Left Eye): Disc is Nasal (Right), Macula/Lesion is Temporal (Left)
    if eye_side.upper() == "OS":
        h_quad = "Temporal" if cx < 112 else "Nasal"
    else:
        h_quad = "Temporal" if cx >= 112 else "Nasal"

    quadrant_name = f"{v_quad}-{h_quad} Quadrant"

    # 5. Tumor Area Percentage
    fundus_area = np.sum(fundus_mask > 0)
    tumor_area_pct = round(float((w * h) / fundus_area * 100), 1)

    # 6. Render Precision Bounding Box & Label
    labeled_img = rgb_224.copy()
    color_red = (239, 68, 68)  # High-visibility crimson
    cv2.rectangle(labeled_img, (x, y), (x + w, y + h), color_red, 2)

    label_text = f"Tumor: {predicted_class}"
    font = cv2.FONT_HERSHEY_SIMPLEX
    font_scale = 0.38
    thickness = 1
    (text_w, text_h), baseline = cv2.getTextSize(label_text, font, font_scale, thickness)

    badge_y1 = max(0, y - text_h - 7)
    badge_y2 = y
    cv2.rectangle(labeled_img, (x, badge_y1), (x + text_w + 10, badge_y2), color_red, -1)
    cv2.putText(
        labeled_img,
        label_text,
        (x + 5, badge_y2 - 3),
        font,
        font_scale,
        (255, 255, 255),
        thickness,
        cv2.LINE_AA
    )

    # Encode full labeled image
    pil_labeled = Image.fromarray(labeled_img)
    buf_labeled = io.BytesIO()
    pil_labeled.save(buf_labeled, format="PNG")
    tumor_img_b64 = f"data:image/png;base64,{base64.b64encode(buf_labeled.getvalue()).decode('utf-8')}"

    # 7. Zoomed High-Resolution Crop (2x magnification)
    crop_pad = 10
    crop_x1 = max(0, x - crop_pad)
    crop_y1 = max(0, y - crop_pad)
    crop_x2 = min(224, x + w + crop_pad)
    crop_y2 = min(224, y + h + crop_pad)

    crop = rgb_224[crop_y1:crop_y2, crop_x1:crop_x2]
    if crop.shape[0] > 0 and crop.shape[1] > 0:
        pil_crop = Image.fromarray(crop).resize((180, 180), Image.Resampling.LANCZOS)
        buf_crop = io.BytesIO()
        pil_crop.save(buf_crop, format="PNG")
        zoom_b64 = f"data:image/png;base64,{base64.b64encode(buf_crop.getvalue()).decode('utf-8')}"
    else:
        zoom_b64 = None

    notes = (
        f"A model-attention region was estimated in the {quadrant_name} "
        f"[x={x}, y={y}, w={w}, h={h}], covering about {tumor_area_pct}% of the image. "
        "This is not a verified lesion or tumor boundary."
    )

    return LocalizationResult(
        has_tumor=True,
        quadrant=quadrant_name,
        bbox=BoundingBox(x=int(x), y=int(y), w=int(w), h=int(h)),
        tumor_area_percentage=tumor_area_pct,
        tumor_image_b64=tumor_img_b64,
        zoomed_crop_b64=zoom_b64,
        notes=notes,
        detection_method="Model attention and contrast estimate (not a verified lesion boundary)"
    )
