"""Preprocessing pipeline for fundus images."""
import cv2
import numpy as np
import torch
from torchvision import transforms
from PIL import Image
from backend.schemas.analysis import PreprocessingInfo, PreprocessingStep

# Standard ImageNet normalization parameters
IMAGENET_MEAN = [0.485, 0.456, 0.406]
IMAGENET_STD = [0.229, 0.224, 0.225]


def _ensure_rgb(image_np: np.ndarray) -> np.ndarray:
    """Normalize grayscale/alpha images to a plain RGB array."""
    arr = np.asarray(image_np)
    if arr.ndim == 2:
        return cv2.cvtColor(arr, cv2.COLOR_GRAY2RGB)
    if arr.ndim == 3 and arr.shape[2] == 1:
        return cv2.cvtColor(arr, cv2.COLOR_GRAY2RGB)
    if arr.ndim == 3 and arr.shape[2] == 4:
        return cv2.cvtColor(arr, cv2.COLOR_RGBA2RGB)
    if arr.ndim == 3 and arr.shape[2] == 3:
        return arr
    raise ValueError(f"Unsupported image array shape {arr.shape}; expected HxWx1, HxWx3, or HxWx4.")


def preprocess_fundus_image(image_np: np.ndarray) -> tuple[torch.Tensor, np.ndarray, PreprocessingInfo]:
    """Applies noise filtering, resizing to 224x224, and ImageNet tensor normalization.

    Args:
        image_np: RGB image array of arbitrary resolution.

    Returns:
        tuple containing:
            - torch.Tensor with shape (1, 3, 224, 224)
            - np.ndarray of RGB image at 224x224
            - PreprocessingInfo metadata for UI checklist
    """
    rgb_image = _ensure_rgb(image_np)

    # 1. Subtle Gaussian blur for high-frequency sensor noise attenuation
    blurred = cv2.GaussianBlur(rgb_image, (3, 3), sigmaX=0.5, sigmaY=0.5)

    # 2. Resize to 224x224 with high-quality Lanczos interpolation
    pil_img = Image.fromarray(blurred).resize((224, 224), Image.Resampling.LANCZOS)
    rgb_224 = np.array(pil_img)

    # 3. Transform to Tensor & ImageNet normalize
    transform = transforms.Compose([
        transforms.ToTensor(),
        transforms.Normalize(mean=IMAGENET_MEAN, std=IMAGENET_STD)
    ])
    tensor = transform(pil_img).unsqueeze(0)  # Shape (1, 3, 224, 224)

    steps = [
        PreprocessingStep(
            name="Resize to 224×224",
            status="Completed",
            details="Lanczos interpolation preserves microvascular detail"
        ),
        PreprocessingStep(
            name="ImageNet Normalization",
            status="Completed",
            details="Zero-centered (μ=[0.485, 0.456, 0.406], σ=[0.229, 0.224, 0.225])"
        ),
        PreprocessingStep(
            name="Gaussian Blur Noise Reduction",
            status="Completed",
            details="Kernel 3×3, σ=0.5 removes high-frequency acquisition noise"
        ),
        PreprocessingStep(
            name="Augmentation Pipeline",
            status="Active (Training)",
            details="Random horizontal/vertical flip, ±15° rotation, slight color jitter"
        ),
    ]

    info = PreprocessingInfo(
        steps=steps,
        input_size="224×224 px",
        normalization="ImageNet (Standard PyTorch Mean/Std)",
        noise_reduction="Gaussian Filter (3×3, σ=0.5)"
    )

    return tensor, rgb_224, info
