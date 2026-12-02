import React from 'react';
import { 
  Info, 
  Cpu, 
  Eye, 
  ShieldAlert, 
  HelpCircle, 
  GitBranch, 
  CheckCircle2, 
  FileText,
  Boxes
} from 'lucide-react';

export default function About() {
  return (
    <div className="max-w-4xl mx-auto space-y-6 py-4 pb-12">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold text-slate-800 tracking-tight flex items-center gap-2">
          <Info className="w-6 h-6 text-blue-600" />
          About EMETS Platform
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Explainable Medical Tumor Screening System — model overview, workflow, and research limitations.
        </p>
      </div>

      {/* Overview Card */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-6 space-y-3">
        <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
          <Eye className="w-4 h-4 text-blue-600" />
          Clinical Mission & Research Scope
        </h3>
        <p className="text-xs text-slate-600 leading-relaxed">
          <strong>EMETS</strong> is a research prototype for reviewing ultra-widefield fundus images. It combines an
          <strong> EfficientNet-B0</strong> image classifier with <strong>Grad-CAM</strong> attention maps and
          <strong> Monte Carlo Dropout</strong> variability estimates. These visualizations describe model behavior;
          they do not verify a tumor, provide a diagnosis, or replace a clinical examination.
        </p>
      </div>

      {/* Model Specifications */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-6 space-y-4">
        <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
          <Cpu className="w-4 h-4 text-indigo-600" />
          Deep Learning Architecture & Explainability
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          <div className="bg-slate-50 p-4 rounded-lg border border-slate-200/80 space-y-2">
            <h4 className="font-bold text-slate-800 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-blue-600"></span>
              EfficientNet-B0 Backbone
            </h4>
            <p className="text-slate-600 leading-relaxed text-[11px]">
              Trained via compound scaling (depth, width, and resolution). Uses mobile inverted bottleneck
              convolutions (MBConv) with Squeeze-and-Excitation optimization, requiring only ~5.3M parameters.
            </p>
          </div>

          <div className="bg-slate-50 p-4 rounded-lg border border-slate-200/80 space-y-2">
            <h4 className="font-bold text-slate-800 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-indigo-600"></span>
              Grad-CAM (Gradient-weighted Class Activation)
            </h4>
            <p className="text-slate-600 leading-relaxed text-[11px]">
              Computes gradients of the target class score with respect to feature activation maps in the final
              convolutional stage (<code className="bg-slate-200 px-1 py-0.5 rounded text-[10px]">model.features[-1]</code>),
              showing image regions that influenced the model. Attention is not a verified lesion boundary.
            </p>
          </div>

          <div className="bg-slate-50 p-4 rounded-lg border border-slate-200/80 space-y-2">
            <h4 className="font-bold text-slate-800 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-600"></span>
              Monte Carlo Dropout Uncertainty
            </h4>
            <p className="text-slate-600 leading-relaxed text-[11px]">
              Performs 20 stochastic forward passes with dropout active at inference time. Computes normalized
              Shannon entropy and agreement rates to flag uncertain or unstable cases.
            </p>
          </div>

          <div className="bg-slate-50 p-4 rounded-lg border border-slate-200/80 space-y-2">
            <h4 className="font-bold text-slate-800 flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
              Weak Localization vs. Object Detection
            </h4>
            <p className="text-slate-600 leading-relaxed text-[11px]">
              Displayed regions are estimated from thresholded attention and image contrast; they are not validated tumor
              boundaries. This prototype has not been trained as a detector or segmentation model.
            </p>
          </div>
        </div>
      </div>

      {/* Limitations & Ethical Use */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-6 space-y-3">
        <h3 className="text-sm font-bold text-slate-800 uppercase tracking-wider flex items-center gap-2">
          <Boxes className="w-4 h-4 text-slate-600" />
          Technical Limitations
        </h3>
        <ul className="list-disc pl-5 text-xs text-slate-600 space-y-1.5 leading-relaxed">
          <li>
            <strong>Weak Localization:</strong> Grad-CAM heatmaps highlight discriminating features (e.g. vascular dilation or exudate margins) which may slightly differ from precise physical lesion boundaries.
          </li>
          <li>
            <strong>Camera Hardware Variations:</strong> Field-of-view differences (30° vs. 50° vs. 200° ultra-widefield) and illumination non-uniformity can affect feature activation.
          </li>
          <li>
            <strong>Ocular Co-morbidities:</strong> Co-existing severe diabetic retinopathy or dense cataracts can degrade image quality and induce classification ambiguity.
          </li>
        </ul>
      </div>

      {/* Prominent Medical Disclaimer */}
      <div className="bg-red-50 border-2 border-red-300 rounded-xl p-5 space-y-2 text-red-900 text-xs">
        <div className="flex items-center gap-2 font-bold text-sm text-red-800">
          <ShieldAlert className="w-5 h-5 text-red-600" />
          Regulatory & Clinical Disclaimer
        </div>
        <p className="leading-relaxed">
          EMETS is strictly intended for <strong>scientific research, clinical education, and triage decision support</strong>.
          It is <strong>NOT</strong> an autonomous diagnostic device and has not received FDA 510(k) or CE-mark medical certification.
          Final medical diagnosis, surgical planning (e.g., enucleation or plaque brachytherapy), and patient management must be
          conducted by certified ophthalmologists and ocular oncologists utilizing comprehensive indirect ophthalmoscopy,
          ocular B-scan ultrasound, and histopathological confirmation.
        </p>
      </div>
    </div>
  );
}

