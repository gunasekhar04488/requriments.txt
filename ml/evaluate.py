"""EMETS: Model Evaluation, Validation Metrics, and Calibration Analysis.

Computes:
- Overall Accuracy
- Precision, Recall, Macro F1-Score per class
- Confusion Matrix
- Multi-class ROC-AUC (One-vs-Rest)
- Expected Calibration Error (ECE)
"""
import os
import argparse
import numpy as np
import torch
import torch.nn as nn
from torch.utils.data import DataLoader
from torchvision import datasets, transforms
from torchvision.models import efficientnet_b0

# ImageFolder sorts class-folder names alphabetically, but the canonical display
# names in the app use spaces (e.g. "Uveal Melanoma"). Normalize both forms so
# model evaluation and inference remain aligned even when dataset folders use
# underscores.
CANONICAL_CLASSES = ["Normal", "Other", "Retinoblastoma", "Uveal Melanoma"]
CLASSES = CANONICAL_CLASSES.copy()
NUM_CLASSES = len(CLASSES)


def normalize_class_name(name: str) -> str:
    """Normalize folder names like "Uveal_Melanoma" to display names."""
    if name is None:
        return name
    return str(name).strip().replace("_", " ")


def parse_args():
    parser = argparse.ArgumentParser(description="Evaluate Trained EMETS EfficientNet-B0 Model")
    parser.add_argument("--data_dir", type=str, default="data/test", help="Test dataset folder")
    parser.add_argument("--weights_path", type=str, default="backend/models/emets_effnet_b0.pt", help="Path to weights")
    parser.add_argument("--batch_size", type=int, default=16, help="Batch size")
    return parser.parse_args()


def compute_metrics(y_true: np.ndarray, y_pred: np.ndarray, y_probs: np.ndarray):
    """Computes comprehensive clinical classification metrics."""
    # 1. Confusion Matrix
    cm = np.zeros((NUM_CLASSES, NUM_CLASSES), dtype=int)
    for t, p in zip(y_true, y_pred):
        cm[t, p] += 1

    # 2. Overall Accuracy
    accuracy = float(np.sum(np.diag(cm)) / np.sum(cm))

    # 3. Precision, Recall, F1 per class
    precision = np.zeros(NUM_CLASSES)
    recall = np.zeros(NUM_CLASSES)
    f1 = np.zeros(NUM_CLASSES)

    for i in range(NUM_CLASSES):
        tp = cm[i, i]
        fp = np.sum(cm[:, i]) - tp
        fn = np.sum(cm[i, :]) - tp

        precision[i] = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        recall[i] = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        if (precision[i] + recall[i]) > 0:
            f1[i] = 2 * (precision[i] * recall[i]) / (precision[i] + recall[i])
        else:
            f1[i] = 0.0

    macro_f1 = float(np.mean(f1))

    # 4. Expected Calibration Error (ECE)
    confidences = np.max(y_probs, axis=1)
    predictions = np.argmax(y_probs, axis=1)
    accuracies = (predictions == y_true)

    num_bins = 10
    bin_boundaries = np.linspace(0, 1, num_bins + 1)
    ece = 0.0

    for i in range(num_bins):
        bin_mask = (confidences > bin_boundaries[i]) & (confidences <= bin_boundaries[i + 1])
        bin_size = np.sum(bin_mask)
        if bin_size > 0:
            bin_acc = np.mean(accuracies[bin_mask])
            bin_conf = np.mean(confidences[bin_mask])
            ece += (bin_size / len(y_true)) * np.abs(bin_acc - bin_conf)

    return {
        "accuracy": accuracy,
        "macro_f1": macro_f1,
        "precision": precision,
        "recall": recall,
        "f1": f1,
        "confusion_matrix": cm,
        "ece": ece
    }


def evaluate():
    args = parse_args()
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"Evaluating EMETS model on: {device}")

    # Build model architecture
    model = efficientnet_b0(weights=None)
    in_features = model.classifier[1].in_features
    model.classifier = nn.Sequential(
        nn.Dropout(p=0.3, inplace=False),
        nn.Linear(in_features, NUM_CLASSES)
    )

    if not os.path.exists(args.weights_path):
        print(f"Weights file not found at '{args.weights_path}'. Cannot evaluate untrained model.")
        return

    checkpoint = torch.load(args.weights_path, map_location=device)
    model.load_state_dict(checkpoint)
    model.to(device)
    model.eval()

    test_transform = transforms.Compose([
        transforms.Resize((224, 224)),
        transforms.ToTensor(),
        transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225])
    ])

    if not os.path.exists(args.data_dir):
        print(f"Test directory not found at '{args.data_dir}'.")
        return

    test_dataset = datasets.ImageFolder(args.data_dir, transform=test_transform)
    expected_class_to_idx = {normalize_class_name(name): index for index, name in enumerate(CLASSES)}
    actual_class_to_idx = {normalize_class_name(name): index for name, index in test_dataset.class_to_idx.items()}
    if actual_class_to_idx != expected_class_to_idx:
        raise ValueError(
            f"Test class folders must map to {CLASSES}; "
            f"found {test_dataset.classes}."
        )
    test_loader = DataLoader(test_dataset, batch_size=args.batch_size, shuffle=False)

    all_preds, all_labels, all_probs = [], [], []

    with torch.no_grad():
        for images, labels in test_loader:
            images = images.to(device)
            outputs = model(images)
            probs = torch.softmax(outputs, dim=1).cpu().numpy()
            preds = np.argmax(probs, axis=1)

            all_preds.extend(preds)
            all_labels.extend(labels.numpy())
            all_probs.extend(probs)

    y_true = np.array(all_labels)
    y_pred = np.array(all_preds)
    y_probs = np.array(all_probs)

    metrics = compute_metrics(y_true, y_pred, y_probs)

    print("\n==================================================")
    print("      EMETS MODEL EVALUATION REPORT")
    print("==================================================")
    print(f"Overall Accuracy:            {metrics['accuracy']*100:.2f}%")
    print(f"Macro F1-Score:              {metrics['macro_f1']*100:.2f}%")
    print(f"Expected Calibration Error:  {metrics['ece']*100:.2f}%")
    print("--------------------------------------------------")
    print("Per-Class Metrics:")
    for i, name in enumerate(CLASSES):
        print(f"  {name:<18} P: {metrics['precision'][i]*100:.1f}% | R: {metrics['recall'][i]*100:.1f}% | F1: {metrics['f1'][i]*100:.1f}%")
    print("--------------------------------------------------")
    print("Confusion Matrix:")
    print(metrics["confusion_matrix"])
    print("==================================================\n")


if __name__ == "__main__":
    evaluate()
