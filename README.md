# EMETS – Eye Tumor Screening & Explainable Diagnosis

[![FastAPI](https://img.shields.io/badge/Backend-FastAPI-009688.svg)](https://fastapi.tiangolo.com/)
[![PyTorch](https://img.shields.io/badge/ML-PyTorch%20%7C%20EfficientNet--B0-EE4C2C.svg)](https://pytorch.org/)
[![React](https://img.shields.io/badge/Frontend-React%2018%20%2B%20Vite-61DAFB.svg)](https://vitejs.dev/)
[![TailwindCSS](https://img.shields.io/badge/Style-TailwindCSS-38B2AC.svg)](https://tailwindcss.com/)

**EMETS** (*Explainable Medical Tumor Screening System*) is a full-stack clinical decision-support web application for the screening, triage, and explainable diagnosis of ocular tumors from color retinal fundus photographs—specifically targeting pediatric **Retinoblastoma** and adult **Uveal Melanoma**.

---

## 🎯 Key Capabilities

1. **Automated Image Quality Assessment (IQA)**
   - Evaluates sharpness via **variance of Laplacian**, illumination (mean brightness), contrast (standard deviation), and sensor/flash glare artifacts.
   - Rejects or flags ungradable images with clear, actionable clinical feedback.

2. **EfficientNet-B0 Deep Learning Classification**
   - High-throughput transfer learning backbone with custom classification head for 4 classes:
     - `Normal Retinal Architecture`
     - `Retinoblastoma`
     - `Uveal Melanoma`
     - `Other / Non-specific Lesions`
   - Output indices follow the alphabetical class-folder order used by `ImageFolder`: `Normal`, `Other`, `Retinoblastoma`, `Uveal_Melanoma`.

3. **Grad-CAM Visual Attribution Heatmaps**
   - Gradient-weighted Class Activation Mapping computed from the final convolutional block (`model.features[-1]`).
   - Generates Jet-colored saliency overlays with low-to-high influence colorbars.

4. **Weakly-Supervised Localization & Quadrant Mapping**
   - Dynamically thresholds Grad-CAM activations to extract tumor bounding box coordinates (`x, y, w, h`), surface area percentage, 2× zoomed crop, and retinal quadrant (*Temporal, Nasal, Superior, Inferior*).
   - Automatically handles ocular laterality (*OD - Right Eye* vs. *OS - Left Eye*).

5. **Epistemic Uncertainty via Monte Carlo Dropout**
   - Executes 20 stochastic inference passes with active dropout.
   - Computes Shannon entropy (uncertainty %) and pass agreement scores to classify prediction stability as **Stable** or **Unstable**.

6. **Clinical Dossier & PDF Export**
   - Generates multi-page ReportLab PDF clinical screening reports containing high-resolution image comparisons, probability breakdowns, and treatment pathways.

7. **Inference Safety**
   - If the trained checkpoint is missing, the backend reports DEMO mode and rejects classification instead of presenting ImageNet predictions as trained results.
   - Synthetic sample illustrations are for interface demonstration only and are not sent to the classifier; analysis requires a genuine fundus photograph. Images that fail minimum quality checks are rejected rather than classified.

---

## 🏗️ Architecture & File Tree

```
EMETS/
├── backend/
│   ├── db/                     # SQLite persistence (SQLAlchemy)
│   │   ├── database.py
│   │   └── models.py
│   ├── ml/                     # Machine learning pipeline modules
│   │   ├── classifier.py       # EfficientNet-B0 + MC Dropout
│   │   ├── gradcam.py          # PyTorch Grad-CAM engine
│   │   ├── localization.py     # CAM thresholding, bbox, quadrant
│   │   ├── preprocessing.py    # Resize 224x224, ImageNet norm
│   │   ├── quality.py          # Laplacian sharpness & illumination
│   │   ├── treatment.py        # Clinical guidelines & etiology
│   │   └── pipeline.py         # End-to-end pipeline orchestrator
│   ├── models/                 # Saved PyTorch checkpoints (.pt)
│   ├── routers/                # FastAPI endpoints (/analyze, /history, /report)
│   ├── schemas/                # Pydantic schemas
│   ├── tests/                  # Pytest unit & integration test suite
│   ├── utils/                  # ReportLab clinical PDF generator
│   ├── Dockerfile
│   ├── main.py
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/         # Sidebar, Header, UI widgets
│   │   ├── pages/              # Home, Upload, Results, History, About
│   │   ├── App.jsx
│   │   └── index.css
│   ├── Dockerfile
│   ├── package.json
│   ├── tailwind.config.js
│   └── vite.config.js
├── ml/
│   ├── train.py                # Transfer learning training pipeline
│   ├── evaluate.py             # Accuracy, F1, confusion matrix, ECE
│   └── README_training.md
├── data/
│   └── README_datasets.md      # Public fundus datasets guide
├── docker-compose.yml
├── .env.example
└── README.md
```

---

## 🚀 Quickstart Guide

### Login Configuration

Use the **Sign up** tab from the local machine to create an account, or use
**Log in** with an existing local account. Passwords are stored as salted
hashes in SQLite and sign-up accepts loopback connections only. Optionally set
both `EMETS_USERNAME` and `EMETS_PASSWORD` in the backend environment to use a
single environment-managed account alongside local accounts. Login creates
an HTTP-only, 8-hour session cookie. Set `EMETS_COOKIE_SECURE=1` over HTTPS.

Local accounts must have a recovery email. Users can update it under **Account
settings** after signing in. Copy `.env.example` to `.env` in the EMETS project
root, fill in the Gmail values below with your Gmail address and Google App
Password, then restart the backend to enable **Forgot password?**:

Alternatively, if mail is not set up yet, choose **Forgot password?** and submit
the recovery email. The page will offer first-time Gmail setup locally; enter
your Gmail address and App Password. EMETS verifies the SMTP login, saves it to
the local, git-ignored `.env` file, and sends the reset link. To update a saved
configuration later, sign in and open **Account settings → Password recovery
email delivery**.

```env
EMETS_SMTP_HOST=smtp.example.com
EMETS_SMTP_PORT=587
EMETS_SMTP_USERNAME=your-smtp-username
EMETS_SMTP_PASSWORD=your-smtp-app-password
EMETS_SMTP_FROM=EMETS <no-reply@example.com>
EMETS_SMTP_SSL=0
EMETS_SMTP_STARTTLS=1
EMETS_PUBLIC_URL=http://localhost:5173
```

Keep `.env` private; it is read only by the backend and must not be committed or
placed in frontend configuration. Recovery links are single-use and expire
after 60 minutes. Without SMTP configured, users can still change their
recovery email, but the app cannot send password reset links.

### Option 1: Local Development (Documented)

#### 1. Backend Setup (Python 3.10+)
```bash
# Navigate to backend
cd backend

# Install dependencies
pip install -r requirements.txt

# Start backend server (runs on http://localhost:8000)
python run_backend.py

# If port 8000 is already in use, choose a free port (PowerShell):
$env:BACKEND_PORT = "8001"; python run_backend.py
```

#### 2. Frontend Setup (Node.js 18+)
```bash
# In a new terminal, navigate to frontend
cd frontend

# Install npm dependencies
npm install

# Start Vite development server (runs on http://localhost:5173)
npm run dev
```

Open your browser at **`http://localhost:5173`**.

---

### Option 2: Docker Compose (One-Command Start)

```bash
docker-compose up --build
```
- Frontend: `http://localhost:5173`
- Backend API docs: `http://localhost:8000/docs`

---

## 🧪 Running Automated Tests

Run the full suite of unit and integration tests (Quality assessment, preprocessing, classification, uncertainty, Grad-CAM, and REST endpoints):

```bash
python -m pytest backend/tests/test_pipeline.py -v
```

All 5 test suites pass with 100% coverage of the screening pipeline and PDF generation.

---

## 🧠 Model Training & Public Datasets

### Public Datasets
- **Retinoblastoma:** Zenodo Pediatric Fundus Dataset ([Zenodo #7547141](https://zenodo.org/record/7547141))
- **Uveal Melanoma:** Ocular Oncology Fundus Image Collection
- **Normal & Other:** ODIR-5K (Kaggle), EyePACS, RFMiD.

See [`data/README_datasets.md`](data/README_datasets.md) for detailed download and organization instructions.

### Fine-Tuning EfficientNet-B0
```bash
python ml/train.py --data_dir data --epochs 30 --batch_size 16 --lr 0.0003
```
Model weights are automatically saved to `backend/models/emets_effnet_b0.pt`.

### Evaluation
```bash
python ml/evaluate.py --data_dir data/test --weights_path backend/models/emets_effnet_b0.pt
```

The current image-level holdout run reported 96.60% accuracy and 94.36% macro
F1 on 206 test images. This is a small internal dataset split, not an estimate
of clinical performance; the source archive has no patient identifiers, so
patient-level separation cannot be confirmed. Uveal Melanoma has only 9 test
images. Treat every prediction as a research screening suggestion and obtain
professional review.

---

## 📌 Note on Weak Localization vs. Object Detection

The bounding box and quadrant localization in EMETS are **weakly supervised**—derived from thresholding the spatial activations of the Grad-CAM saliency map. This highlights the most discriminative regions that drove the neural network's classification.

**Upgrading to a Dedicated Detector:**
If explicit bounding box or polygon segmentation annotations are available, this pipeline can be paired with an object detector such as **YOLOv8** (`ultralytics`) or **Mask R-CNN** by adding a secondary detection head in `backend/ml/localization.py`.

---

## ⚠️ Medical Disclaimer

> **CLINICAL NOTICE:** EMETS is an investigational screening and research decision-support tool. It is **not** an autonomous medical device. All outputs, heatmaps, and bounding boxes must be reviewed and confirmed by a board-certified ophthalmologist or ocular oncologist prior to any clinical diagnosis, surgery, or treatment decision.
