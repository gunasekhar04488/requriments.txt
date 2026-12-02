import React, { useState } from 'react';
import { 
  FileDown, 
  RotateCcw, 
  CheckCircle, 
  AlertTriangle, 
  HelpCircle, 
  Eye, 
  Layers, 
  Crosshair, 
  Activity, 
  Download, 
  ShieldAlert, 
  Info,
  Calendar,
  Sparkles,
  User
} from 'lucide-react';

export default function Results({ analysis, onNewAnalysis }) {
  const [downloadingPdf, setDownloadingPdf] = useState(false);

  if (!analysis) {
    return (
      <div className="max-w-4xl mx-auto py-16 text-center space-y-4">
        <div className="w-16 h-16 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center mx-auto">
          <Eye className="w-8 h-8" />
        </div>
        <h3 className="text-lg font-bold text-slate-800">No Active Analysis</h3>
        <p className="text-xs text-slate-500 max-w-sm mx-auto">
          Upload an ocular fundus image to initiate screening, or select a previous analysis from History.
        </p>
        <button
          onClick={onNewAnalysis}
          className="px-5 py-2.5 rounded-lg bg-blue-600 text-white font-semibold text-xs shadow-md hover:bg-blue-700 transition"
        >
          Upload New Image
        </button>
      </div>
    );
  }

  const {
    id,
    timestamp,
    client_name = 'Anonymous Patient',
    age,
    gender,
    filename,
    resolution,
    original_image_b64,
    quality,
    preprocessing,
    classification,
    uncertainty,
    localization,
    explainability,
    five_step_flow,
    treatment,
    disclaimer,
  } = analysis;

  const isTargetTumor = ['Retinoblastoma', 'Uveal Melanoma'].includes(classification.predicted_class);
  const isOther = classification.predicted_class === 'Other';
  const needsReview = classification.confidence_percentage < 70 || uncertainty.prediction_stability !== 'Stable';
  const resultTone = isTargetTumor
    ? 'red'
    : isOther
      ? 'amber'
      : 'emerald';

  const handleDownloadPdf = async () => {
    setDownloadingPdf(true);
    try {
      const response = await fetch(`/api/report/${id}.pdf`);
      if (!response.ok) throw new Error('PDF generation failed');
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      const safeName = client_name.replace(/[^a-zA-Z0-9]/g, '_');
      a.download = `EMETS_Report_${safeName}_${classification.predicted_class}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error(err);
      alert('Failed to download PDF report. Please try again.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6 py-2 pb-12">
      {/* ROW 1: Analysis Result Banner */}
      <div className="bg-white rounded-xl border border-slate-200/90 p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-lg bg-blue-600 text-white flex items-center justify-center shadow-md shadow-blue-500/20">
            <Eye className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-slate-800">Analysis Result Dashboard</h2>
              <span className="text-[11px] font-mono bg-slate-100 text-slate-600 px-2 py-0.5 rounded border border-slate-200">
                ID: {id.slice(0, 8)}
              </span>
              {classification.is_demo_model && (
                <span className="text-[10px] bg-amber-100 text-amber-800 font-bold px-2 py-0.5 rounded border border-amber-300">
                  DEMO MODEL
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-500 mt-1">
              <span className="flex items-center gap-1 font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                <User className="w-3.5 h-3.5" />
                Patient: {client_name}
              </span>
              {(age !== null && age !== undefined) && <span>Age: <strong className="text-slate-700">{age}</strong></span>}
              {gender && <span>Gender: <strong className="text-slate-700">{gender}</strong></span>}
              <span className="flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                {timestamp}
              </span>
              <span>•</span>
              <span>File: <strong className="text-slate-700">{filename}</strong></span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={handleDownloadPdf}
            disabled={downloadingPdf}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold transition border border-slate-200"
          >
            <FileDown className="w-3.5 h-3.5" />
            {downloadingPdf ? 'Exporting...' : 'Export PDF'}
          </button>
          <button
            onClick={onNewAnalysis}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm shadow-blue-600/30 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            New Analysis
          </button>
        </div>
      </div>

      <div className={`rounded-xl border p-4 flex items-start gap-3 ${needsReview ? 'bg-amber-50 border-amber-300 text-amber-950' : 'bg-blue-50 border-blue-200 text-blue-950'}`}>
        <AlertTriangle className={`w-5 h-5 flex-shrink-0 mt-0.5 ${needsReview ? 'text-amber-600' : 'text-blue-600'}`} />
        <div className="text-xs leading-relaxed">
          <p className="font-bold">Research screening output — not a diagnosis</p>
          <p className="mt-0.5">{needsReview ? 'This result has a lower model score or unstable repeated predictions. Do not rely on the suggested class; arrange review by an eye care professional.' : 'Even stable, high-scoring model outputs can be wrong. Have every result reviewed by an eye care professional.'} The displayed score is not a clinically calibrated probability.</p>
        </div>
      </div>

      {/* ROW 2: Three Visual Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        {/* Card 1: Original Fundus Image */}
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-blue-600" />
                Original Fundus Image
              </h3>
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                  quality.passed
                    ? 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                    : 'bg-red-100 text-red-800 border border-red-300'
                }`}
              >
                {quality.passed ? 'Quality: Pass' : 'Quality: Fail'}
              </span>
            </div>

            <div className="relative rounded-lg overflow-hidden bg-black aspect-square flex items-center justify-center border border-slate-200 shadow-inner">
              <img
                src={original_image_b64}
                alt="Original Fundus"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div className="mt-3 pt-2.5 border-t border-slate-100 flex items-center justify-between text-[11px] text-slate-500">
            <span>Resolution: <strong className="text-slate-700">{resolution}</strong></span>
            <span>Client: <strong className="text-slate-700 truncate max-w-[120px]">{client_name}</strong></span>
          </div>
        </div>

        {/* Card 2: Model Localization */}
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Crosshair className="w-3.5 h-3.5 text-red-600" />
                Model Attention Region (Not Diagnostic)
              </h3>
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded-full ${
                  isTargetTumor
                    ? 'bg-red-100 text-red-800 border border-red-300'
                    : isOther
                      ? 'bg-amber-100 text-amber-800 border border-amber-300'
                      : 'bg-emerald-100 text-emerald-800 border border-emerald-300'
                }`}
              >
                {isTargetTumor
                  ? 'Target class suggestion'
                  : isOther
                    ? 'Non-specific class'
                    : 'Normal class suggestion'}
              </span>
            </div>

            <div className="relative rounded-lg overflow-hidden bg-black aspect-square flex items-center justify-center border border-slate-200 shadow-inner">
              <img
                src={localization.tumor_image_b64}
                alt="Estimated model attention region"
                className="w-full h-full object-cover"
              />

              {/* High-Resolution Zoomed Crop Overlay in Corner */}
              {localization.zoomed_crop_b64 && (
                <div className="absolute bottom-2 right-2 w-20 h-20 rounded-md border-2 border-red-500 overflow-hidden shadow-lg bg-black">
                  <img
                    src={localization.zoomed_crop_b64}
                    alt="Zoomed Tumor"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute bottom-0 inset-x-0 bg-red-600/95 text-white text-[8px] font-bold text-center py-0.5">
                    Zoom (2×)
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="mt-3 pt-2.5 border-t border-slate-100 space-y-1 text-[11px] text-slate-600">
            <div className="flex justify-between items-center">
              <span>Model-estimated region:</span>
              <strong className="text-red-700 font-semibold">{localization.quadrant}</strong>
            </div>
            {localization.bbox && (
              <div className="flex justify-between items-center text-[10px] text-slate-500">
                <span>Box: [x:{localization.bbox.x}, y:{localization.bbox.y}, w:{localization.bbox.w}, h:{localization.bbox.h}]</span>
                <span className="font-semibold text-slate-700">Area: ~{localization.tumor_area_percentage}%</span>
              </div>
            )}
          </div>
        </div>

        {/* Card 3: Grad-CAM Explainability */}
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-3">
              <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-500" />
                Grad-CAM Explainability
              </h3>
              <span className="text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200 px-2 py-0.5 rounded-full">
                Attention Heatmap
              </span>
            </div>

            <div className="relative rounded-lg overflow-hidden bg-black aspect-square flex items-center justify-center border border-slate-200 shadow-inner">
              <img
                src={explainability.gradcam_b64}
                alt="Grad-CAM Overlay"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div className="mt-3 pt-2.5 border-t border-slate-100 space-y-1.5">
            {/* Colorbar */}
            <div className="space-y-1">
              <div className="h-2 w-full rounded-full bg-gradient-to-r from-blue-700 via-cyan-400 via-yellow-400 to-red-600"></div>
              <div className="flex justify-between text-[9px] text-slate-500 font-medium px-0.5">
                <span>Low Saliency</span>
                <span>Medium</span>
                <span>High Influence</span>
              </div>
            </div>
            <p className="text-[10px] text-slate-500 leading-snug line-clamp-2">
              {explainability.caption}
            </p>
          </div>
        </div>
      </div>

      {/* ROW 3: Four Diagnostic & Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Card 1: Image Quality Assessment */}
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Quality Assessment</h4>
              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${quality.passed ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-800'}`}>
                {quality.passed ? 'PASS' : 'FAIL'}
              </span>
            </div>

            <div className="flex items-center gap-3 mb-3">
              <img
                src={quality.thumbnail_b64}
                alt="Quality thumbnail"
                className="w-14 h-14 rounded-lg object-cover border border-slate-200 shadow-sm"
              />
              <div className="space-y-0.5 text-[11px]">
                <p className="text-slate-500">Sharpness (Laplacian):</p>
                <p className="font-bold text-slate-800">{quality.sharpness} <span className="font-normal text-slate-400">({quality.sharpness_status})</span></p>
              </div>
            </div>

            <div className="space-y-1.5 text-[11px] border-t border-slate-100 pt-2 text-slate-600">
              <div className="flex justify-between">
                <span>Illumination:</span>
                <span className="font-semibold text-slate-800">{quality.illumination} ({quality.illumination_status})</span>
              </div>
              <div className="flex justify-between">
                <span>Contrast:</span>
                <span className="font-semibold text-slate-800">{quality.contrast} ({quality.contrast_status})</span>
              </div>
              <div className="flex justify-between">
                <span>Artifacts:</span>
                <span className="font-semibold text-slate-800 truncate max-w-[110px]" title={quality.artifacts}>{quality.artifacts}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Card 2: Preprocessing Checklist */}
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Preprocessing</h4>
              <span className="text-[10px] font-bold bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded">
                PIPELINE
              </span>
            </div>

            <div className="space-y-2 mt-2">
              {preprocessing.steps.map((step, idx) => (
                <div key={idx} className="flex items-start gap-2 text-[11px]">
                  <CheckCircle className="w-3.5 h-3.5 text-emerald-500 flex-shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold text-slate-800 leading-tight">{step.name}</p>
                    <p className="text-[10px] text-slate-400 leading-tight">{step.status}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="text-[10px] text-slate-400 pt-2 border-t border-slate-100 mt-2">
            Target Resolution: 224×224 px
          </div>
        </div>

        {/* Card 3: EfficientNet-B0 Classification */}
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Classification</h4>
              <span className="text-[10px] font-bold bg-indigo-100 text-indigo-800 px-1.5 py-0.5 rounded">
                EfficientNet-B0
              </span>
            </div>

            <div className={`p-2 rounded-lg text-center mb-3 ${
              resultTone === 'red'
                ? 'bg-red-50 border border-red-200 text-red-900'
                : resultTone === 'amber'
                  ? 'bg-amber-50 border border-amber-200 text-amber-900'
                  : 'bg-emerald-50 border border-emerald-200 text-emerald-900'
            }`}>
              <p className="text-[10px] uppercase font-bold tracking-wider opacity-80">Model class (not a diagnosis)</p>
              <p className="text-sm font-extrabold">{classification.predicted_class}</p>
              <p className="text-[11px] font-semibold mt-0.5">
                {classification.confidence_percentage}% Model score
              </p>
            </div>
            {isOther && (
              <p className="text-[10px] text-amber-800 bg-amber-50 border border-amber-200 rounded-md p-2 mb-3">
                “Other” is a non-specific catch-all label. It does not mean a tumor was detected and cannot localize one.
              </p>
            )}

            <div className="space-y-1.5">
              {classification.probabilities.map((prob) => (
                <div key={prob.class_name} className="space-y-0.5">
                  <div className="flex justify-between text-[10px] font-semibold text-slate-700">
                    <span className="truncate max-w-[110px]">{prob.class_name}</span>
                    <span>{prob.percentage}%</span>
                  </div>
                  <div className="h-1.5 w-full bg-slate-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        prob.class_name === classification.predicted_class
                          ? resultTone === 'red'
                            ? 'bg-red-500'
                            : resultTone === 'amber'
                              ? 'bg-amber-500'
                              : 'bg-emerald-500'
                          : 'bg-blue-300'
                      }`}
                      style={{ width: `${Math.max(3, prob.percentage)}%` }}
                    ></div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Card 4: Confidence & Uncertainty Analysis */}
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-4 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between mb-2">
              <h4 className="text-xs font-bold text-slate-800 uppercase tracking-wider">Uncertainty & Stability</h4>
              <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                uncertainty.prediction_stability === 'Stable' 
                  ? 'bg-emerald-100 text-emerald-800' 
                  : 'bg-amber-100 text-amber-800'
              }`}>
                {uncertainty.prediction_stability}
              </span>
            </div>

            <div className="flex items-center justify-center py-2">
              <div className="relative w-24 h-24 flex items-center justify-center">
                <svg className="w-full h-full transform -rotate-90" viewBox="0 0 36 36">
                  <path
                    className="text-slate-100"
                    strokeWidth="3.5"
                    stroke="currentColor"
                    fill="none"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                  <path
                    className={resultTone === 'red' ? "text-red-500" : resultTone === 'amber' ? "text-amber-500" : "text-emerald-500"}
                    strokeDasharray={`${classification.confidence_percentage}, 100`}
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    stroke="currentColor"
                    fill="none"
                    d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  />
                </svg>
                <div className="absolute flex flex-col items-center justify-center text-center">
                  <span className="text-sm font-extrabold text-slate-800">
                    {classification.confidence_percentage}%
                  </span>
                  <span className="text-[9px] text-slate-400 font-medium">Model score</span>
                </div>
              </div>
            </div>

            <div className="space-y-1 text-[11px] text-slate-600 pt-1 border-t border-slate-100">
              <div className="flex justify-between">
                <span>Uncertainty:</span>
                <span className="font-semibold text-slate-800">±{uncertainty.uncertainty_percentage}%</span>
              </div>
              <div className="flex justify-between">
                <span>MC Passes:</span>
                <span className="font-semibold text-slate-800">{uncertainty.mc_passes} Samples</span>
              </div>
              <div className="flex justify-between">
                <span>Pass Agreement:</span>
                <span className="font-semibold text-slate-800">{Math.round(uncertainty.agreement_score * 100)}%</span>
              </div>
            </div>
          </div>
          <p className="text-[9px] text-slate-400 mt-2 leading-tight">
            Monte Carlo Dropout enables reliable epistemic uncertainty estimation.
          </p>
        </div>
      </div>

      {/* ROW 4: 5-Step Flow + Treatment Information + Report Summary Table */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* 5-Step Pipeline Flow */}
        <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-5 space-y-4">
          <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-blue-600" />
            How the Model Predicted This Result
          </h3>
          <div className="space-y-3 relative before:absolute before:inset-0 before:left-3 before:w-0.5 before:bg-slate-200">
            {five_step_flow.map((step) => (
              <div key={step.step_number} className="relative flex items-start gap-3 pl-1">
                <div className="w-5 h-5 rounded-full bg-blue-600 text-white text-[10px] font-bold flex items-center justify-center z-10 shadow-sm">
                  {step.step_number}
                </div>
                <div className="flex-1">
                  <div className="flex items-center justify-between">
                    <p className="text-xs font-bold text-slate-800">{step.name}</p>
                    <span className="text-[9px] bg-slate-100 text-slate-600 px-1.5 py-0.5 rounded font-medium">
                      {step.status}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                    {step.summary}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* General Class Context and Review Note */}
        <div className="lg:col-span-2 bg-white rounded-xl border border-slate-200/90 shadow-sm p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold text-slate-800 uppercase tracking-wider flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5 text-blue-600" />
              General Class Context (Not Medical Advice)
            </h3>
            <span className="text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
              {treatment.disease_name}
            </span>
          </div>

          <div className="space-y-3 text-xs">
            <div>
              <h4 className="font-bold text-slate-800 text-[11px] uppercase tracking-wide">Class context</h4>
              <p className="text-slate-600 mt-0.5 leading-relaxed">{treatment.what_is_it}</p>
            </div>

            <div>
              <h4 className="font-bold text-slate-800 text-[11px] uppercase tracking-wide">Care decisions</h4>
              <ul className="list-disc pl-4 mt-1 space-y-1 text-slate-600">
                {treatment.treatment_options.map((opt, i) => (
                  <li key={i}>{opt}</li>
                ))}
              </ul>
            </div>

            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <div className="flex-1 bg-slate-50 p-2.5 rounded-lg border border-slate-200/80">
                <span className="text-[10px] font-bold text-slate-700 uppercase">Prognosis:</span>
                <p className="text-[11px] text-slate-600 mt-0.5 leading-snug">{treatment.prognosis}</p>
              </div>
              <div className="flex-1 bg-amber-50 p-2.5 rounded-lg border border-amber-200">
                <span className="text-[10px] font-bold text-amber-900 uppercase">Review note:</span>
                <p className="text-[11px] text-amber-800 mt-0.5 leading-snug font-medium">{treatment.recommendation}</p>
              </div>
            </div>
          </div>

          {/* Screening Report Summary Table with PDF Button */}
          <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-500">
              <span>Research screening summary for <strong>{client_name}</strong>.</span>
            </div>
            <button
              onClick={handleDownloadPdf}
              disabled={downloadingPdf}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-md shadow-blue-600/20 transition"
            >
              <Download className="w-4 h-4" />
              {downloadingPdf ? 'Compiling PDF...' : 'Download Full Report (PDF)'}
            </button>
          </div>
        </div>
      </div>

      {/* FOOTER SECTION: Model limitations and medical disclaimer */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-6 space-y-6">
        <div>
          <h3 className="text-sm font-bold text-slate-800 tracking-tight">
            What This Model Can and Cannot Tell You
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Model class scores do not determine disease cause, presence, or prognosis.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 text-xs">
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80 space-y-1.5">
            <h4 className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-blue-600"></span>
              1. Cause
            </h4>
            <p className="text-slate-600 text-[11px] leading-relaxed">
              {treatment.why_develop.what_changes}
            </p>
          </div>

          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80 space-y-1.5">
            <h4 className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-indigo-600"></span>
              2. Disease process
            </h4>
            <p className="text-slate-600 text-[11px] leading-relaxed">
              {treatment.why_develop.how_it_happens}
            </p>
          </div>

          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200/80 space-y-1.5">
            <h4 className="font-bold text-slate-800 text-xs flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-600"></span>
              3. Image limits
            </h4>
            <p className="text-slate-600 text-[11px] leading-relaxed">
              {treatment.why_develop.what_image_tells}
            </p>
          </div>
        </div>

        {/* Bottom Disclaimer */}
        <div className="bg-red-50 border border-red-200/90 rounded-xl p-4 flex items-start gap-3 text-red-900 text-xs">
          <ShieldAlert className="w-5 h-5 text-red-600 flex-shrink-0 mt-0.5" />
          <div className="leading-relaxed">
            <span className="font-bold">Research use only:</span> {disclaimer}
          </div>
        </div>
      </div>
    </div>
  );
}
