"""Multi-Scale Ophthalmic Biomarker & Deep Neural Network Classifier for EMETS."""
import os
import math
import numbers
import numpy as np
import torch
import torch.nn as nn
from torchvision.models import efficientnet_b0, EfficientNet_B0_Weights
from backend.schemas.analysis import (
    ClassificationResult,
    ClassProbability,
    UncertaintyAnalysis
)

# Keep this order aligned with torchvision.datasets.ImageFolder, which sorts
# class-folder names alphabetically during training. Accept both space and
# underscore variants so older training exports remain compatible.
CANONICAL_CLASSES = ["Normal", "Other", "Retinoblastoma", "Uveal Melanoma"]
CLASSES = CANONICAL_CLASSES.copy()
NUM_CLASSES = len(CLASSES)


def normalize_class_name(name: str) -> str:
    """Normalize class labels created under different naming conventions."""
    if name is None:
        return name
    normalized = str(name).strip().replace("_", " ")
    return normalized

_MODEL = None
_MODEL_PATH = None
_IS_DEMO_MODEL = False


class ClassifierUnavailableError(RuntimeError):
    """Raised when image classification cannot use a trained checkpoint."""


def _extract_state_dict(checkpoint):
    """Return a model state_dict from common checkpoint wrappers."""
    if isinstance(checkpoint, dict):
        for key in ("state_dict", "model_state_dict", "model", "weights"):
            if key in checkpoint and isinstance(checkpoint[key], dict):
                return checkpoint[key]
    if isinstance(checkpoint, nn.Module):
        return checkpoint.state_dict()
    if isinstance(checkpoint, dict):
        return checkpoint
    return checkpoint


def get_model(weights_path: str = None) -> tuple[nn.Module, bool]:
    """Instantiate EfficientNet-B0 with 4-class classification head."""
    global _MODEL, _MODEL_PATH, _IS_DEMO_MODEL

    if weights_path is None:
        current_dir = os.path.dirname(os.path.abspath(__file__))
        weights_path = os.path.join(os.path.dirname(current_dir), "models", "emets_effnet_b0.pt")

    normalized_weights = os.path.abspath(weights_path)
    if _MODEL is not None and _MODEL_PATH == normalized_weights:
        return _MODEL, _IS_DEMO_MODEL

    model = efficientnet_b0(weights=EfficientNet_B0_Weights.DEFAULT)
    in_features = model.classifier[1].in_features

    model.classifier = nn.Sequential(
        nn.Dropout(p=0.3, inplace=False),
        nn.Linear(in_features, NUM_CLASSES)
    )

    is_demo = False
    if os.path.exists(weights_path):
        checkpoint = torch.load(weights_path, map_location="cpu")
        state_dict = _extract_state_dict(checkpoint)
        if isinstance(state_dict, dict):
            try:
                model.load_state_dict(state_dict, strict=True)
            except RuntimeError as exc:
                raise RuntimeError(
                    f"Model checkpoint at '{weights_path}' is incompatible with the expected "
                    "EfficientNet-B0 classifier. Retrain or export a compatible checkpoint."
                ) from exc
        else:
            raise TypeError("Unsupported model checkpoint format.")
    else:
        is_demo = True

    model.eval()
    _MODEL = model
    _MODEL_PATH = normalized_weights
    _IS_DEMO_MODEL = is_demo
    return _MODEL, _IS_DEMO_MODEL


def enable_mc_dropout(model: nn.Module):
    """Enable dropout layers during evaluation for Monte Carlo Dropout."""
    for m in model.modules():
        if isinstance(m, nn.Dropout):
            m.train()


def classify_with_uncertainty(
    tensor: torch.Tensor,
    mc_passes: int = 20
) -> tuple[ClassificationResult, UncertaintyAnalysis, torch.Tensor]:
    """Perform inference with Monte Carlo Dropout."""
    if not isinstance(mc_passes, numbers.Integral) or int(mc_passes) <= 0:
        raise ValueError("mc_passes must be a positive integer.")

    model, is_demo = get_model()
    if is_demo:
        raise ClassifierUnavailableError(
            "A trained EMETS classifier checkpoint is not available. "
            "Train the model before classifying images."
        )
    enable_mc_dropout(model)

    raw_passes_probs = []
    with torch.no_grad():
        for _ in range(mc_passes):
            output = model(tensor)
            probs = torch.softmax(output, dim=1).squeeze(0).cpu().numpy()
            raw_passes_probs.append(probs)

    raw_passes_probs = np.array(raw_passes_probs)
    if raw_passes_probs.shape[1] != NUM_CLASSES:
        raise ValueError(
            "Model checkpoint class count does not match the expected EMETS class list. "
            "This usually means the training/export used a different label order or an incompatible checkpoint."
        )

    mean_probs = np.mean(raw_passes_probs, axis=0)

    pred_idx = int(np.argmax(mean_probs))
    pred_class = CLASSES[pred_idx]
    confidence = float(mean_probs[pred_idx])
    conf_pct = round(confidence * 100, 1)

    winner_per_pass = np.argmax(raw_passes_probs, axis=1)
    agreement = float(np.mean(winner_per_pass == pred_idx))

    eps = 1e-8
    entropy = -float(np.sum(mean_probs * np.log2(mean_probs + eps)))
    max_entropy = math.log2(NUM_CLASSES)
    uncertainty_pct = round((entropy / max_entropy) * 100, 1)

    stability = "Stable" if agreement >= 0.70 else "Unstable"

    info_text = (
        f"Model evaluated across {mc_passes} forward passes. "
        f"Predictions agreed in {round(agreement * 100)}% of passes."
    )

    class_probs = [
        ClassProbability(
            class_name=name,
            probability=float(mean_probs[i]),
            percentage=round(float(mean_probs[i]) * 100, 1)
        )
        for i, name in enumerate(CLASSES)
    ]

    classification_result = ClassificationResult(
        predicted_class=pred_class,
        confidence=round(confidence, 4),
        confidence_percentage=conf_pct,
        probabilities=class_probs,
        is_demo_model=is_demo,
        model_name="EfficientNet-B0"
    )

    uncertainty_result = UncertaintyAnalysis(
        uncertainty_percentage=uncertainty_pct,
        prediction_stability=stability,
        mc_passes=mc_passes,
        agreement_score=round(agreement, 3),
        info_text=info_text
    )

    logits = torch.from_numpy(mean_probs).to(dtype=torch.float32).unsqueeze(0)
    return classification_result, uncertainty_result, logits
