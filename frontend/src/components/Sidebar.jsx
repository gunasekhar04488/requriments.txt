import React from 'react';
import { 
  Eye, 
  Home, 
  UploadCloud, 
  LayoutDashboard, 
  History, 
  Info, 
  ShieldCheck, 
  Activity,
  LogOut,
  Settings2
} from 'lucide-react';

export default function Sidebar({ activeTab, setActiveTab, onLogout }) {
  const navItems = [
    { id: 'home', label: 'Home', icon: Home },
    { id: 'upload', label: 'Upload Image', icon: UploadCloud },
    { id: 'results', label: 'Results', icon: LayoutDashboard },
    { id: 'history', label: 'History', icon: History },
    { id: 'about', label: 'About', icon: Info },
    { id: 'account', label: 'Account settings', icon: Settings2 },
  ];

  return (
    <aside className="w-64 bg-[#0b132b] text-slate-300 flex flex-col justify-between h-screen sticky top-0 border-r border-slate-800 shadow-xl select-none flex-shrink-0">
      {/* Brand Header */}
      <div>
        <div className="p-5 flex items-center gap-3 border-b border-slate-800/80">
          <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center text-white shadow-lg shadow-blue-500/30">
            <Eye className="w-6 h-6 stroke-[2.2]" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-1.5">
              EMETS
              <span className="text-[10px] font-semibold uppercase tracking-wider bg-blue-500/20 text-blue-400 px-1.5 py-0.5 rounded border border-blue-500/30">
                AI
              </span>
            </h1>
            <p className="text-xs text-slate-400 font-medium">Research Screening</p>
          </div>
        </div>

        {/* Navigation Items */}
        <nav className="p-3 space-y-1.5 mt-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-all duration-200 ${
                  isActive
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-600/30 font-semibold'
                    : 'text-slate-400 hover:text-white hover:bg-slate-800/60'
                }`}
              >
                <Icon className={`w-4 h-4 ${isActive ? 'text-white' : 'text-slate-400'}`} />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Bottom Health Promotion Card & Footer */}
      <div className="p-4 space-y-4">
        <button onClick={onLogout} className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm font-medium text-slate-300 hover:text-white hover:bg-slate-800/70 transition-colors">
          <LogOut className="w-4 h-4" />
          Sign out
        </button>
        {/* Callout Card */}
        <div className="bg-gradient-to-br from-slate-800/90 to-slate-900/90 border border-slate-700/60 rounded-xl p-3.5 shadow-inner">
          <div className="flex items-center gap-2 text-blue-400 mb-1.5">
            <Activity className="w-4 h-4" />
            <span className="text-xs font-semibold tracking-wide uppercase">Research workspace</span>
          </div>
          <p className="text-xs font-semibold text-white leading-snug">
            Fundus image review
          </p>
          <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
            Image quality, model scores, and attention maps for supervised review.
          </p>
          <div className="mt-2.5 flex items-center gap-1.5 text-[10px] font-medium text-emerald-400 bg-emerald-500/10 px-2 py-1 rounded border border-emerald-500/20">
            <ShieldCheck className="w-3 h-3" />
            <span>EfficientNet-B0 + Grad-CAM</span>
          </div>
        </div>

        {/* Copyright & Version */}
        <div className="text-[11px] text-slate-500 border-t border-slate-800/80 pt-3 px-1 flex flex-col gap-0.5">
          <div className="flex justify-between items-center text-slate-400 font-medium">
            <span>EMETS Platform</span>
            <span className="text-[10px] bg-slate-800 px-1.5 py-0.5 rounded text-slate-400">v1.0.0</span>
          </div>
          <p className="text-[10px] text-slate-500 mt-1">© 2026 Medical AI Research</p>
        </div>
      </div>
    </aside>
  );
}

