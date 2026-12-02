"""Return cautious review language for a model class suggestion.

This module intentionally avoids inferring treatment, prognosis, or disease
mechanism from a fundus-image classifier output.
"""
from backend.schemas.analysis import TreatmentInfo

VALID_CLASSES = {"Normal", "Other", "Retinoblastoma", "Uveal Melanoma"}


def get_treatment_info(predicted_class: str) -> TreatmentInfo:
    """Build non-prescriptive context; the predicted class is not a diagnosis."""
    class_name = predicted_class if predicted_class in VALID_CLASSES else "Other"
    return TreatmentInfo(
        disease_name=f"{class_name} model class suggestion",
        what_is_it=(
            f"The image classifier assigned the {class_name} category. This output does not confirm "
            "or rule out a disease and should be interpreted alongside a complete eye examination."
        ),
        treatment_options=[
            "EMETS does not select or recommend treatment.",
            "A qualified eye care professional should determine any follow-up after clinical assessment.",
        ],
        prognosis="Prognosis cannot be determined from this image classification.",
        recommendation=(
            "Research screening output only. Do not use this result to make treatment decisions; "
            "seek independent review from a qualified eye care professional."
        ),
        why_develop={
            "what_changes": "Not determined by this image classifier.",
            "how_it_happens": "Not determined by this image classifier.",
            "what_image_tells": "A class score and attention map do not establish cause or diagnosis.",
        },
    )
