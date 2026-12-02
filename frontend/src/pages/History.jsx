import React, { useState, useEffect } from 'react';
import { 
  History as HistoryIcon, 
  Trash2, 
  FileDown, 
  ExternalLink, 
  RefreshCw, 
  Eye, 
  AlertCircle,
  Calendar,
  CheckCircle2,
  XCircle,
  User
} from 'lucide-react';

export default function History({ onSelectAnalysis, onNavigateResults }) {
  const [historyList, setHistoryList] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const fetchHistory = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch('/api/history');
      if (!res.ok) throw new Error('Failed to retrieve history');
      const data = await res.json();
      setHistoryList(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, []);

  const handleView = async (id) => {
    try {
      const res = await fetch(`/api/result/${id}`);
      if (!res.ok) throw new Error('Could not load analysis details');
      const fullAnalysis = await res.json();
      onSelectAnalysis(fullAnalysis);
      onNavigateResults();
    } catch (err) {
      alert(`Error loading analysis: ${err.message}`);
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this screening record?')) return;
    try {
      const res = await fetch(`/api/result/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete record');
      setHistoryList((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      alert(`Delete error: ${err.message}`);
    }
  };

  const handleDownloadPdf = (id, clientName, predictedClass) => {
    const url = `/api/report/${id}.pdf`;
    const a = document.createElement('a');
    a.href = url;
    const safeName = (clientName || 'Patient').replace(/[^a-zA-Z0-9]/g, '_');
    a.download = `EMETS_Report_${safeName}_${predictedClass}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  return (
    <div className="max-w-6xl mx-auto space-y-6 py-4">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-xl font-bold text-slate-800 tracking-tight flex items-center gap-2">
            <HistoryIcon className="w-6 h-6 text-blue-600" />
            Patient Screening History Archive
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            Browse, re-examine, and export research screening records.
          </p>
        </div>
        <button
          onClick={fetchHistory}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50 transition shadow-sm"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Archive
        </button>
      </div>

      {/* Main Table Card */}
      <div className="bg-white rounded-xl border border-slate-200/90 shadow-sm overflow-hidden">
        {loading ? (
          <div className="py-16 text-center text-xs text-slate-500 space-y-2">
            <RefreshCw className="w-6 h-6 animate-spin mx-auto text-blue-600" />
            <p>Loading historical screening records...</p>
          </div>
        ) : error ? (
          <div className="p-6 text-center text-xs text-red-600 space-y-2">
            <AlertCircle className="w-6 h-6 mx-auto" />
            <p>{error}</p>
          </div>
        ) : historyList.length === 0 ? (
          <div className="py-16 text-center text-xs text-slate-400 space-y-3">
            <Eye className="w-10 h-10 mx-auto text-slate-300" />
            <p className="font-semibold text-slate-600">No Historical Screenings Found</p>
            <p>Upload a fundus photograph on the Upload page to create your first report.</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50/80 border-b border-slate-200 text-slate-500 font-bold uppercase tracking-wider text-[10px]">
                  <th className="py-3 px-4">Fundus</th>
                  <th className="py-3 px-4">Patient / Client Name</th>
                  <th className="py-3 px-4">Screening Date</th>
                  <th className="py-3 px-4">Model Class Suggestion</th>
                  <th className="py-3 px-4">Model Score</th>
                  <th className="py-3 px-4">Quality</th>
                  <th className="py-3 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {historyList.map((item) => {
                  const isTargetClass = ['Retinoblastoma', 'Uveal Melanoma'].includes(item.predicted_class);
                  const isOtherClass = item.predicted_class === 'Other';
                  return (
                    <tr key={item.id} className="hover:bg-slate-50/60 transition-colors">
                      {/* Thumbnail */}
                      <td className="py-3 px-4">
                        {item.thumbnail_b64 ? (
                          <img
                            src={item.thumbnail_b64}
                            alt="thumb"
                            className="w-11 h-11 rounded-lg object-cover border border-slate-200 shadow-sm"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-lg bg-slate-100 flex items-center justify-center text-slate-400">
                            <Eye className="w-5 h-5" />
                          </div>
                        )}
                      </td>

                      {/* Client Name & ID */}
                      <td className="py-3 px-4">
                        <div className="font-bold text-slate-800 flex items-center gap-1.5">
                          <User className="w-3.5 h-3.5 text-blue-600" />
                          <span>{item.client_name || 'Anonymous Patient'}</span>
                        </div>
                        <div className="text-[10px] text-slate-400 font-mono mt-0.5">
                          File: {item.filename} • ID: {item.id.slice(0, 8)}
                        </div>
                        {(item.age !== null && item.age !== undefined) || item.gender ? (
                          <div className="text-[10px] text-slate-500 mt-1">
                            {item.age !== null && item.age !== undefined ? `Age ${item.age}` : ''}{item.age !== null && item.age !== undefined && item.gender ? ' · ' : ''}{item.gender || ''}
                          </div>
                        ) : null}
                      </td>

                      {/* Timestamp */}
                      <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                        <div className="flex items-center gap-1.5">
                          <Calendar className="w-3.5 h-3.5 text-slate-400" />
                          <span>{item.timestamp}</span>
                        </div>
                      </td>

                      {/* Predicted Class */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className={`text-[11px] font-bold px-2.5 py-0.5 rounded-full inline-flex items-center gap-1 ${
                            isTargetClass
                              ? 'bg-red-100 text-red-800 border border-red-200'
                              : isOtherClass
                                ? 'bg-amber-100 text-amber-800 border border-amber-200'
                                : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                          }`}
                        >
                          {item.predicted_class}
                        </span>
                      </td>

                      {/* Confidence */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-bold text-slate-800">{item.confidence}%</div>
                        <div className="text-[10px] text-slate-400">±{item.uncertainty}% uncertain</div>
                      </td>

                      {/* Quality */}
                      <td className="py-3 px-4 whitespace-nowrap">
                        {item.quality_passed ? (
                          <span className="text-emerald-700 font-semibold flex items-center gap-1 text-[11px]">
                            <CheckCircle2 className="w-3.5 h-3.5" /> Pass
                          </span>
                        ) : (
                          <span className="text-amber-700 font-semibold flex items-center gap-1 text-[11px]">
                            <XCircle className="w-3.5 h-3.5" /> Review
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            onClick={() => handleView(item.id)}
                            className="p-1.5 rounded-md text-blue-600 hover:bg-blue-50 transition"
                            title="View Full Dashboard"
                          >
                            <ExternalLink className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDownloadPdf(item.id, item.client_name, item.predicted_class)}
                            className="p-1.5 rounded-md text-emerald-600 hover:bg-emerald-50 transition"
                            title="Download PDF Report"
                          >
                            <FileDown className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => handleDelete(item.id)}
                            className="p-1.5 rounded-md text-slate-400 hover:text-red-600 hover:bg-red-50 transition"
                            title="Delete Record"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
