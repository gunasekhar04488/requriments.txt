"""EMETS: EfficientNet-B0 Transfer Learning Training Pipeline.

Features:
- Folder-based dataset loader (data/train, data/val)
- Medical fundus augmentations (flips, slight rotations, color jitter)
- Inverse class-frequency weighted CrossEntropyLoss
- AdamW optimizer with Cosine Annealing learning rate schedule
- Early stopping tracking validation loss / F1 score
- Checkpoint export to backend/models/emets_effnet_b0.pt
"""
import os
import sys
import copy
import argparse
import numpy as np
import torch
import torch.nn as nn
from torch.utils.data import DataLoader
from torchvision import datasets, transforms
from torchvision.models import efficientnet_b0, EfficientNet_B0_Weights

# ImageFolder sorts class-folder names alphabetically. Keep this order aligned
# with backend.ml.classifier.CLASSES so output indices retain the right labels.
CLASSES = ["Normal", "Other", "Retinoblastoma", "Uveal Melanoma"]
NUM_CLASSES = len(CLASSES)


def normalize_class_name(name: str) -> str:
    """Normalize legacy underscore labels to the canonical display names."""
    if name is None:
        return name
    return str(name).strip().replace("_", " ")


def parse_args():
    parser = argparse.ArgumentParser(description="Train EfficientNet-B0 for Eye Tumor Screening")
    parser.add_argument("--data_dir", type=str, default="data", help="Root data folder containing train/val")
    parser.add_argument("--output_path", type=str, default="backend/models/emets_effnet_b0.pt", help="Path to save best model weights")
    parser.add_argument("--epochs", type=int, default=25, help="Maximum training epochs")
    parser.add_argument("--batch_size", type=int, default=16, help="Batch size")
    parser.add_argument("--lr", type=float, default=3e-4, help="Initial learning rate")
    parser.add_argument("--patience", type=int, default=6, help="Early stopping patience")
    parser.add_argument("--resume", action="store_true", help="Continue from an existing output checkpoint")
    return parser.parse_args()


def get_data_loaders(data_dir: str, batch_size: int):
    """Builds PyTorch DataLoaders with medical-grade data augmentation."""
    train_transform = transforms.Compose([
        transforms.Resize((224, 224)),
        transforms.RandomHorizontalFlip(p=0.5),
        transforms.RandomVerticalFlip(p=0.3),
        transforms.RandomRotation(degrees=15),
        transforms.ColorJitter(brightness=0.15, contrast=0.15, saturation=0.1),
        transforms.ToTensor(),
        transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225])
    ])

    val_transform = transforms.Compose([
        transforms.Resize((224, 224)),
        transforms.ToTensor(),
        transforms.Normalize(mean=[0.485, 0.456, 0.406], std=[0.229, 0.224, 0.225])
    ])

    train_dir = os.path.join(data_dir, "train")
    val_dir = os.path.join(data_dir, "val")

    if not os.path.exists(train_dir) or not os.path.exists(val_dir):
        raise FileNotFoundError(f"Missing train or val folders under {data_dir}.")

    train_dataset = datasets.ImageFolder(train_dir, transform=train_transform)
    val_dataset = datasets.ImageFolder(val_dir, transform=val_transform)
    expected_class_to_idx = {normalize_class_name(name): index for index, name in enumerate(CLASSES)}
    train_class_to_idx = {normalize_class_name(name): index for name, index in train_dataset.class_to_idx.items()}
    val_class_to_idx = {normalize_class_name(name): index for name, index in val_dataset.class_to_idx.items()}

    if train_class_to_idx != expected_class_to_idx:
        raise ValueError(
            f"Training class folders must be exactly {CLASSES}; "
            f"found {train_dataset.classes}."
        )
    if val_class_to_idx != expected_class_to_idx:
        raise ValueError(
            f"Validation class folders must be exactly {CLASSES}; "
            f"found {val_dataset.classes}."
        )

    train_loader = DataLoader(train_dataset, batch_size=batch_size, shuffle=True, num_workers=2, pin_memory=True)
    val_loader = DataLoader(val_dataset, batch_size=batch_size, shuffle=False, num_workers=2, pin_memory=True)

    # Compute class weights to counter dataset imbalance
    class_counts = np.bincount(train_dataset.targets, minlength=NUM_CLASSES)
    total_samples = len(train_dataset)
    class_weights = total_samples / (NUM_CLASSES * np.maximum(class_counts, 1).astype(float))
    weights_tensor = torch.tensor(class_weights, dtype=torch.float32)

    print(f"Dataset loaded: {len(train_dataset)} training images, {len(val_dataset)} validation images.")
    print(f"Class distribution: {dict(zip(train_dataset.classes, class_counts))}")
    print(f"Calculated loss class weights: {weights_tensor.numpy()}")

    return train_loader, val_loader, weights_tensor


def build_model():
    """Instantiate EfficientNet-B0 with ImageNet backbone and custom classifier head."""
    model = efficientnet_b0(weights=EfficientNet_B0_Weights.DEFAULT)

    # Fine-tuning strategy: freeze early layers, unfreeze top stages
    for param in model.features[:-3].parameters():
        param.requires_grad = False

    in_features = model.classifier[1].in_features
    model.classifier = nn.Sequential(
        nn.Dropout(p=0.3, inplace=False),
        nn.Linear(in_features, NUM_CLASSES)
    )
    return model


def train():
    args = parse_args()
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"Training EMETS EfficientNet-B0 on: {device}")

    try:
        train_loader, val_loader, class_weights = get_data_loaders(args.data_dir, args.batch_size)
    except Exception as e:
        print(f"Error loading datasets: {e}")
        print("Please ensure your dataset is placed under data/train/<class> and data/val/<class>.")
        sys.exit(1)

    model = build_model().to(device)
    if args.resume and os.path.exists(args.output_path):
        model.load_state_dict(torch.load(args.output_path, map_location=device, weights_only=True))
        print(f"Resuming from checkpoint: {args.output_path}")
    criterion = nn.CrossEntropyLoss(weight=class_weights.to(device))
    optimizer = torch.optim.AdamW(
        filter(lambda p: p.requires_grad, model.parameters()),
        lr=args.lr,
        weight_decay=1e-2
    )
    scheduler = torch.optim.lr_scheduler.CosineAnnealingLR(optimizer, T_max=args.epochs, eta_min=1e-6)

    best_val_loss = float("inf")
    best_weights = copy.deepcopy(model.state_dict())
    patience_counter = 0

    os.makedirs(os.path.dirname(args.output_path), exist_ok=True)

    for epoch in range(1, args.epochs + 1):
        # 1. Training Phase
        model.train()
        train_loss = 0.0
        train_correct = 0
        total_train = 0

        for images, labels in train_loader:
            images, labels = images.to(device), labels.to(device)
            optimizer.zero_grad()

            outputs = model(images)
            loss = criterion(outputs, labels)
            loss.backward()
            optimizer.step()

            train_loss += loss.item() * images.size(0)
            preds = outputs.argmax(dim=1)
            train_correct += (preds == labels).sum().item()
            total_train += images.size(0)

        scheduler.step()
        train_loss /= total_train
        train_acc = train_correct / total_train

        # 2. Validation Phase
        model.eval()
        val_loss = 0.0
        val_correct = 0
        total_val = 0

        with torch.no_grad():
            for images, labels in val_loader:
                images, labels = images.to(device), labels.to(device)
                outputs = model(images)
                loss = criterion(outputs, labels)

                val_loss += loss.item() * images.size(0)
                preds = outputs.argmax(dim=1)
                val_correct += (preds == labels).sum().item()
                total_val += images.size(0)

        val_loss /= total_val
        val_acc = val_correct / total_val

        print(
            f"Epoch [{epoch:02d}/{args.epochs:02d}] "
            f"Train Loss: {train_loss:.4f} Acc: {train_acc*100:.2f}% | "
            f"Val Loss: {val_loss:.4f} Acc: {val_acc*100:.2f}% | "
            f"LR: {scheduler.get_last_lr()[0]:.6f}"
        )

        # Early stopping & best checkpoint checkpointing
        if val_loss < best_val_loss:
            best_val_loss = val_loss
            best_weights = copy.deepcopy(model.state_dict())
            patience_counter = 0
            torch.save(best_weights, args.output_path)
            print(f" -> Best checkpoint saved to {args.output_path} (Val Loss: {best_val_loss:.4f})")
        else:
            patience_counter += 1
            if patience_counter >= args.patience:
                print(f"Early stopping triggered after {epoch} epochs without improvement.")
                break

    print(f"Training complete. Optimal model weights exported to: {args.output_path}")


if __name__ == "__main__":
    train()
