import React from 'react';
import { Activity, ShieldCheck } from 'lucide-react';

export default function Header({ isDemoModel = false, systemStatus = 'Checking' }) {
  const ready = systemStatus === 'Ready';
  return (
    <header className="bg-white border-b border-slate-200/80 px-8 py-3.5 flex items-center justify-between sticky top-0 z-30 shadow-sm">
      {/* Title & Tagline */}
      <div>
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-bold text-slate-800 tracking-tight">
            EMETS — Fundus Image Research Screening
          </h2>
          {isDemoModel && (
            <span className="bg-amber-100 text-amber-800 border border-amber-300 text-xs font-semibold px-2 py-0.5 rounded-full flex items-center gap-1">
              DEMO MODEL – Not Trained
            </span>
          )}
        </div>
        <p className="text-xs text-blue-600 font-medium tracking-wide">
          Image quality • Model review • Professional oversight
        </p>
      </div>

      {/* Right controls: System status & User chip */}
      <div className="flex items-center gap-4">
        {/* System Ready indicator */}
        <div className="flex items-center gap-2 bg-slate-50 border border-slate-200/80 px-3 py-1.5 rounded-full text-xs font-medium text-slate-600 shadow-sm">
          <span className={`relative inline-flex h-2.5 w-2.5 rounded-full ${ready ? 'bg-emerald-500' : systemStatus === 'Offline' ? 'bg-red-500' : 'bg-amber-400'}`}>
            {ready && <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-60" />}
          </span>
          <span className="text-slate-700 font-semibold">{systemStatus === 'Ready' ? 'Model service ready' : systemStatus === 'Offline' ? 'Service offline' : 'Connecting'}</span>
        </div>

        {/* User Chip */}
        <div className="flex items-center gap-2 bg-blue-50 border border-blue-200/80 px-3.5 py-1.5 rounded-full shadow-sm text-xs text-blue-900 font-semibold">
          <div className="w-5 h-5 rounded-full bg-blue-600 text-white flex items-center justify-center">
            <ShieldCheck className="w-3 h-3" />
          </div>
          <span>Research workspace</span>
        </div>
      </div>
    </header>
  );
}

