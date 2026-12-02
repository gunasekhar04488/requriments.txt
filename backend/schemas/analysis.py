"""Pydantic schemas for EMETS request/response structures."""
from typing import List, Optional, Dict, Any
from pydantic import BaseModel, Field


class QualityAssessment(BaseModel):
    passed: bool
    sharpness: float = Field(..., description="Variance of Laplacian (blur metric)")
    sharpness_status: str = Field(..., description="'Optimal', 'Acceptable', or 'Blurry'")
    illumination: float = Field(..., description="Mean pixel brightness")
    illumination_status: str = Field(..., description="'Optimal', 'Low', or 'Overexposed'")
    contrast: float = Field(..., description="Pixel intensity standard deviation")
    contrast_status: str = Field(..., description="'Good' or 'Low'")
    artifacts: str = Field(..., description="Artifact detection message")
    reasons: List[str] = Field(default_factory=list)
    thumbnail_b64: str = Field(..., description="Base64 encoded quality thumbnail")


class PreprocessingStep(BaseModel):
    name: str
    status: str
    details: str


class PreprocessingInfo(BaseModel):
    steps: List[PreprocessingStep]
    input_size: str = "224x224"
    normalization: str = "ImageNet (mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225])"
    noise_reduction: str = "Gaussian Blur (sigma=0.5)"


class ClassProbability(BaseModel):
    class_name: str
    probability: float
    percentage: float


class ClassificationResult(BaseModel):
    predicted_class: str
    confidence: float
    confidence_percentage: float
    probabilities: List[ClassProbability]
    is_demo_model: bool
    model_name: str = "EfficientNet-B0 (Transfer Learning)"


class UncertaintyAnalysis(BaseModel):
    uncertainty_percentage: float
    prediction_stability: str = Field(..., description="'Stable' or 'Unstable'")
    mc_passes: int = 20
    agreement_score: float
    info_text: str


class BoundingBox(BaseModel):
    x: int
    y: int
    w: int
    h: int


class LocalizationResult(BaseModel):
    has_tumor: bool = Field(..., description="Predicted target category indicator only; it does not verify tumor presence")
    quadrant: str
    bbox: Optional[BoundingBox] = None
    tumor_area_percentage: float
    tumor_image_b64: str
    zoomed_crop_b64: Optional[str] = None
    notes: str
    detection_method: str = "Model attention and contrast estimate (not a verified lesion boundary)"


class ExplainabilityResult(BaseModel):
    gradcam_b64: str
    caption: str
    color_bar: Dict[str, Any]


class TreatmentInfo(BaseModel):
    disease_name: str
    what_is_it: str
    treatment_options: List[str]
    prognosis: str
    recommendation: str
    why_develop: Dict[str, str]


class StepFlowItem(BaseModel):
    step_number: int
    name: str
    summary: str
    status: str = "Completed"


class AnalysisResponse(BaseModel):
    id: str
    timestamp: str
    client_name: str = "Anonymous Patient"
    age: Optional[int] = None
    gender: Optional[str] = None
    filename: str
    resolution: str
    original_image_b64: str
    quality: QualityAssessment
    preprocessing: PreprocessingInfo
    classification: ClassificationResult
    uncertainty: UncertaintyAnalysis
    localization: LocalizationResult
    explainability: ExplainabilityResult
    five_step_flow: List[StepFlowItem]
    treatment: TreatmentInfo
    disclaimer: str


class HistoryItem(BaseModel):
    id: str
    client_name: str = "Anonymous Patient"
    age: Optional[int] = None
    gender: Optional[str] = None
    filename: str
    timestamp: str
    predicted_class: str
    confidence: float
    uncertainty: float
    quality_passed: bool
    resolution: str
    thumbnail_b64: Optional[str] = None
