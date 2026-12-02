import React, { useState, useRef } from 'react';
import { 
  UploadCloud, 
  Image as ImageIcon, 
  AlertCircle, 
  CheckCircle2, 
  Loader2, 
  Eye, 
  ArrowRight,
  Info,
  User,
  Trash2
} from 'lucide-react';

export default function Upload({ onAnalysisComplete, onNavigateResults }) {
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [eyeSide, setEyeSide] = useState('OD');
  const [clientName, setClientName] = useState('');
  const [age, setAge] = useState('');
  const [gender, setGender] = useState('');
  const [loading, setLoading] = useState(false);
  const [loadingStep, setLoadingStep] = useState('');
  const [error, setError] = useState(null);
  const [syntheticSample, setSyntheticSample] = useState(false);
  const fileInputRef = useRef(null);

  const handleFileChange = (selectedFile) => {
    setError(null);
    if (!selectedFile) return;

    const validTypes = ['image/jpeg', 'image/png', 'image/jpg'];
    if (!validTypes.includes(selectedFile.type)) {
      setError('Invalid file format. Please upload a high-resolution JPG or PNG fundus image.');
      return;
    }

    if (selectedFile.size > 25 * 1024 * 1024) {
      setError('File size exceeds the 25MB limit.');
      return;
    }

    setSyntheticSample(false);
    setFile(selectedFile);
    const reader = new FileReader();
    reader.onload = () => setPreview(reader.result);
    reader.readAsDataURL(selectedFile);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileChange(e.dataTransfer.files[0]);
    }
  };

  const removeFile = () => {
    setFile(null);
    setPreview(null);
    setSyntheticSample(false);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const loadSampleImage = (type, samplePatientName) => {
    setError(null);
    setSyntheticSample(true);
    setLoading(true);
    setLoadingStep('Generating calibrated synthetic fundus sample...');
    setClientName(samplePatientName);

    const canvas = document.createElement('canvas');
    canvas.width = 448;
    canvas.height = 448;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, 448, 448);

    const grad = ctx.createRadialGradient(224, 224, 40, 224, 224, 210);
    grad.addColorStop(0, '#c85028');
    grad.addColorStop(0.7, '#a03814');
    grad.addColorStop(1, '#501505');

    ctx.beginPath();
    ctx.arc(224, 224, 205, 0, Math.PI * 2);
    ctx.fillStyle = grad;
    ctx.fill();

    const discX = eyeSide === 'OD' ? 140 : 308;
    const discGrad = ctx.createRadialGradient(discX, 224, 5, discX, 224, 35);
    discGrad.addColorStop(0, '#ffe8ba');
    discGrad.addColorStop(1, '#e29e50');
    ctx.beginPath();
    ctx.arc(discX, 224, 30, 0, Math.PI * 2);
    ctx.fillStyle = discGrad;
    ctx.fill();

    const maculaX = eyeSide === 'OD' ? 290 : 158;
    ctx.beginPath();
    ctx.arc(maculaX, 224, 18, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(70, 15, 5, 0.55)';
    ctx.fill();

    if (type === 'Retinoblastoma') {
      const lesionX = 275;
      const lesionY = 155;
      const tumorGrad = ctx.createRadialGradient(lesionX, lesionY, 10, lesionX, lesionY, 52);
      tumorGrad.addColorStop(0, '#ffffff');
      tumorGrad.addColorStop(0.5, '#fef08a');
      tumorGrad.addColorStop(1, 'rgba(234, 179, 8, 0.3)');
      ctx.beginPath();
      ctx.arc(lesionX, lesionY, 48, 0, Math.PI * 2);
      ctx.fillStyle = tumorGrad;
      ctx.fill();
    } else if (type === 'Uveal Melanoma') {
      const lesionX = 265;
      const lesionY = 285;
      const tumorGrad = ctx.createRadialGradient(lesionX, lesionY, 8, lesionX, lesionY, 55);
      tumorGrad.addColorStop(0, '#36180e');
      tumorGrad.addColorStop(0.7, '#1c0c07');
      tumorGrad.addColorStop(1, 'rgba(10, 4, 2, 0.5)');
      ctx.beginPath();
      ctx.arc(lesionX, lesionY, 52, 0, Math.PI * 2);
      ctx.fillStyle = tumorGrad;
      ctx.fill();
    }

    canvas.toBlob((blob) => {
      const sampleFile = new File([blob], `sample_${type.toLowerCase().replace(' ', '_')}.jpg`, { type: 'image/jpeg' });
      setFile(sampleFile);
      setPreview(canvas.toDataURL('image/jpeg'));
      setLoading(false);
      setLoadingStep('');
    }, 'image/jpeg', 0.95);
  };

  const handleAnalyze = async () => {
    if (syntheticSample) {
      setError('This synthetic illustration is for the interface demo only, not a real fundus image. Upload a genuine fundus photograph for screening.');
      return;
    }

    if (!file) {
      setError('Please select or drop a fundus image first.');
      return;
    }

    setLoading(true);
    setError(null);
    setLoadingStep('Assessing image sharpness and illumination...');

    const formData = new FormData();
    formData.append('file', file);
    formData.append('eye_side', eyeSide);
    formData.append('client_name', clientName.trim() || 'Anonymous Patient');
    if (age) formData.append('age', age);
    if (gender) formData.append('gender', gender);

    try {
      setTimeout(() => setLoadingStep('Extracting deep features with EfficientNet-B0...'), 600);
      setTimeout(() => setLoadingStep('Generating model attention map...'), 1200);
      setTimeout(() => setLoadingStep('Running Monte Carlo Dropout uncertainty passes...'), 1800);

      const response = await fetch('/api/analyze', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || 'Analysis failed. Please check image quality.');
      }

      const result = await response.json();
      onAnalysisComplete(result);
      onNavigateResults();
    } catch (err) {
      console.error(err);
      setError(err.message || 'Network error connecting to screening engine.');
    } finally {
      setLoading(false);
      setLoadingStep('');
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6 py-4">
      <div>
        <h2 className="text-xl font-bold text-slate-800 tracking-tight flex items-center gap-2">
          <UploadCloud className="w-6 h-6 text-blue-600" />
          Fundus Image Upload & Patient Details
        </h2>
        <p className="text-xs text-slate-500 mt-1">
          Upload a color fundus photograph for image quality checks and an AI assisted research screening estimate.
        </p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm p-6 space-y-6">
        {/* Patient / Client Name Input */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pb-4 border-b border-slate-100">
          <div>
            <label className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-1.5 mb-1.5">
              <User className="w-3.5 h-3.5 text-blue-600" />
              Client / Patient Name
            </label>
            <input
              type="text"
              value={clientName}
              onChange={(e) => setClientName(e.target.value)}
              placeholder="e.g. John Doe, Emily Watson, Case #402"
              className="w-full px-3.5 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent text-slate-800 font-medium placeholder:text-slate-400"
            />
            <p className="text-[10px] text-slate-400 mt-1">Saved with this screening record and its PDF export.</p>
          </div>

          <div>
            <label htmlFor="patient-age" className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1.5">Age</label>
            <input id="patient-age" type="number" min="0" max="120" value={age} onChange={(e) => setAge(e.target.value)} placeholder="Age in years" className="w-full px-3.5 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-800 placeholder:text-slate-400" />
          </div>

          <div>
            <label htmlFor="patient-gender" className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1.5">Gender</label>
            <select id="patient-gender" value={gender} onChange={(e) => setGender(e.target.value)} className="w-full px-3.5 py-2 text-xs border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-800">
              <option value="">Select (optional)</option>
              <option>Female</option>
              <option>Male</option>
              <option>Other</option>
              <option>Prefer not to say</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-bold text-slate-700 uppercase tracking-wider block mb-1.5">
              Ocular Laterality (Eye Side)
            </label>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setEyeSide('OD')}
                className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all ${
                  eyeSide === 'OD'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                OD (Right Eye)
              </button>
              <button
                type="button"
                onClick={() => setEyeSide('OS')}
                className={`flex-1 py-2 rounded-lg text-xs font-bold transition-all ${
                  eyeSide === 'OS'
                    ? 'bg-blue-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                OS (Left Eye)
              </button>
            </div>
            <p className="text-[10px] text-slate-400 mt-1">Used to calibrate anatomical Temporal vs Nasal quadrant mapping.</p>
          </div>
        </div>

        {/* Drag & Drop Zone */}
        <div
          onDragOver={(e) => e.preventDefault()}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          className={`border-2 border-dashed rounded-xl p-8 text-center cursor-pointer transition-colors ${
            preview 
              ? 'border-blue-300 bg-blue-50/20' 
              : 'border-slate-300 hover:border-blue-400 bg-slate-50/60'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png"
            className="hidden"
            onChange={(e) => { handleFileChange(e.target.files?.[0]); e.target.value = ''; }}
          />

          {preview ? (
            <div className="space-y-4">
              <div className="relative inline-block rounded-xl overflow-hidden shadow-md border border-slate-200 bg-black">
                <img
                  src={preview}
                  alt="Fundus preview"
                  className="w-56 h-56 object-cover"
                />
                <div className="absolute top-2 right-2 bg-emerald-500 text-white text-[10px] font-bold px-2 py-0.5 rounded-full shadow-sm flex items-center gap-1">
                  <CheckCircle2 className="w-3 h-3" />
                  Ready
                </div>
                <button
                  type="button"
                  aria-label="Remove selected image"
                  title="Remove image"
                  onClick={(e) => { e.stopPropagation(); removeFile(); }}
                  className="absolute top-2 left-2 bg-white/95 text-red-600 hover:bg-red-600 hover:text-white p-2 rounded-full shadow-md transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              <div className="text-xs text-slate-600">
                <p className="font-semibold text-slate-800">{file?.name}</p>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  {(file?.size / (1024 * 1024)).toFixed(2)} MB • Click or drag to replace
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-3 py-4">
              <div className="w-14 h-14 rounded-full bg-blue-100 text-blue-600 flex items-center justify-center mx-auto shadow-inner">
                <UploadCloud className="w-7 h-7" />
              </div>
              <div>
                <p className="text-sm font-bold text-slate-700">
                  Drop your ocular fundus photograph here, or <span className="text-blue-600 underline">browse</span>
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  Supports JPG and PNG up to 25 MB. High-resolution captures recommended.
                </p>
              </div>
            </div>
          )}
        </div>

        {/* Quick Sample Presets */}
        <div className="pt-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-500 mb-2">
            <Info className="w-3.5 h-3.5" />
            <span>Synthetic interface illustrations (not valid model inputs):</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => loadSampleImage('Retinoblastoma', 'Ethan Miller (Pediatric)')}
              className="text-xs font-medium bg-red-50 text-red-700 hover:bg-red-100 border border-red-200 px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5"
            >
              <Eye className="w-3.5 h-3.5" />
              Sample Retinoblastoma (Child Case)
            </button>
            <button
              type="button"
              onClick={() => loadSampleImage('Uveal Melanoma', 'Robert Sterling (Adult)')}
              className="text-xs font-medium bg-amber-50 text-amber-800 hover:bg-amber-100 border border-amber-200 px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5"
            >
              <Eye className="w-3.5 h-3.5" />
              Sample Uveal Melanoma (Adult Case)
            </button>
            <button
              type="button"
              onClick={() => loadSampleImage('Normal', 'Sarah Jenkins (Normal Checkup)')}
              className="text-xs font-medium bg-emerald-50 text-emerald-800 hover:bg-emerald-100 border border-emerald-200 px-3 py-1.5 rounded-lg transition-colors flex items-center gap-1.5"
            >
              <Eye className="w-3.5 h-3.5" />
              Sample Normal Retina
            </button>
          </div>
        </div>

        {/* Error Alert */}
        {error && (
          <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-red-700 text-xs flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 text-red-600 flex-shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold">Analysis Error: </span>
              {error}
            </div>
          </div>
        )}

        {/* Action Button */}
        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={handleAnalyze}
            disabled={!file || loading}
            className={`px-8 py-3 rounded-xl font-bold text-sm shadow-md transition-all duration-200 flex items-center gap-2 ${
              !file || loading
                ? 'bg-slate-200 text-slate-400 cursor-not-allowed shadow-none'
                : 'bg-blue-600 hover:bg-blue-700 text-white shadow-blue-600/30 hover:shadow-lg'
            }`}
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Screening Fundus...</span>
              </>
            ) : (
              <>
                <span>Analyze Fundus</span>
                <ArrowRight className="w-4 h-4" />
              </>
            )}
          </button>
        </div>

        {/* Progress indicator during analysis */}
        {loading && (
          <div className="p-4 bg-blue-50/60 border border-blue-200 rounded-xl space-y-2">
            <div className="flex items-center justify-between text-xs font-semibold text-blue-900">
              <span className="flex items-center gap-2">
                <Loader2 className="w-3.5 h-3.5 animate-spin text-blue-600" />
                {loadingStep || 'Processing pipeline...'}
              </span>
              <span className="text-[11px] text-blue-600 font-mono">Step Active</span>
            </div>
            <div className="w-full bg-blue-200/60 h-1.5 rounded-full overflow-hidden">
              <div className="bg-blue-600 h-full w-2/3 rounded-full animate-pulse"></div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
