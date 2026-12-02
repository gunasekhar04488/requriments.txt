import React from 'react';
import {
  ArrowRight,
  Check,
  Eye,
  FileText,
  ImagePlus,
  ScanSearch,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';

const steps = [
  { number: '01', title: 'Add a fundus image', text: 'Choose a JPG or PNG and record the patient details.' },
  { number: '02', title: 'Review the model output', text: 'See the image quality check, class scores, and attention map.' },
  { number: '03', title: 'Confirm with a specialist', text: 'Use the result as a research aid, then follow professional review.' },
];

export default function Home({ onNavigateUpload }) {
  return (
    <div className="max-w-7xl mx-auto space-y-8 py-3 pb-12">
      <section className="relative overflow-hidden rounded-[2rem] bg-[#0b1733] text-white shadow-xl">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_78%_22%,rgba(56,189,248,0.23),transparent_38%),radial-gradient(ellipse_at_15%_100%,rgba(79,70,229,0.35),transparent_50%)]" />
        <div className="relative grid lg:grid-cols-[1.12fr_.88fr] items-center gap-10 p-7 sm:p-10 lg:p-14">
          <div className="max-w-2xl">
            <div className="inline-flex items-center gap-2 rounded-full border border-cyan-200/20 bg-white/5 px-3.5 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-cyan-100">
              <Sparkles className="w-3.5 h-3.5" /> Research screening workspace
            </div>
            <h1 className="mt-6 text-4xl sm:text-5xl xl:text-[3.5rem] font-semibold leading-[1.08] tracking-tight">
              A clearer view of every fundus image.
            </h1>
            <p className="mt-5 max-w-xl text-sm sm:text-base leading-7 text-slate-300">
              EMETS organizes image quality checks, model class scores, and visual attention maps in one review flow for intraocular tumor research.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <button onClick={onNavigateUpload} className="inline-flex items-center gap-2.5 rounded-xl bg-cyan-300 px-5 py-3 text-sm font-bold text-slate-950 shadow-lg shadow-cyan-950/20 transition hover:-translate-y-0.5 hover:bg-cyan-200">
                <ImagePlus className="w-4 h-4" /> Start a screening <ArrowRight className="w-4 h-4" />
              </button>
              <span className="text-xs text-slate-400">JPG or PNG · up to 25 MB</span>
            </div>
            <div className="mt-8 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-300">
              {['Image quality checks', 'Four model classes', 'Reviewable attention maps'].map((item) => (
                <span key={item} className="inline-flex items-center gap-1.5"><Check className="w-3.5 h-3.5 text-cyan-300" />{item}</span>
              ))}
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-[430px]">
            <div className="absolute -inset-8 rounded-full bg-cyan-300/10 blur-3xl" />
            <div className="relative rounded-3xl border border-white/10 bg-white/[0.07] p-4 shadow-2xl backdrop-blur-sm">
              <div className="flex items-center justify-between px-2 pb-4">
                <div>
                  <p className="text-xs font-semibold text-white">Review overview</p>
                  <p className="mt-1 text-[10px] text-slate-400">Illustrative interface · no patient data</p>
                </div>
                <span className="rounded-full border border-emerald-300/20 bg-emerald-300/10 px-2.5 py-1 text-[10px] font-semibold text-emerald-200">Workflow</span>
              </div>
              <div className="grid grid-cols-[1fr_1fr] gap-3">
                <div className="relative flex aspect-square items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-[#101d3a]">
                  <div className="relative h-[78%] w-[78%] overflow-hidden rounded-full border border-orange-200/20 bg-[radial-gradient(circle_at_52%_48%,#d37d4b_0%,#8e3929_55%,#361b28_100%)] shadow-[0_0_36px_rgba(232,126,74,0.2)]">
                    <div className="absolute left-[22%] top-[28%] h-5 w-5 rounded-full bg-amber-100/80 blur-[1px]" />
                    <div className="absolute left-[59%] top-[55%] h-7 w-7 rounded-full bg-rose-300/20 blur-md" />
                    <div className="absolute inset-[9%] rounded-full border border-white/10" />
                    <div className="absolute inset-[19%] rounded-full border border-white/10" />
                  </div>
                  <span className="absolute bottom-2 left-2 rounded-md bg-slate-950/60 px-2 py-1 text-[9px] text-slate-200">Image quality</span>
                </div>
                <div className="flex flex-col justify-between rounded-2xl border border-white/10 bg-slate-950/30 p-4">
                  <div>
                    <div className="flex items-center gap-2 text-[10px] font-medium text-slate-300"><ScanSearch className="w-3.5 h-3.5 text-cyan-300" /> Model review</div>
                    <div className="mt-5 h-2 rounded-full bg-white/10"><div className="h-2 w-3/4 rounded-full bg-cyan-300" /></div>
                    <div className="mt-2 flex justify-between text-[9px] text-slate-500"><span>Class scores</span><span>Example</span></div>
                  </div>
                  <div className="rounded-xl border border-amber-200/15 bg-amber-200/5 p-3 text-[10px] leading-4 text-amber-100">
                    Review with an eye care professional
                  </div>
                </div>
              </div>
              <div className="mt-3 flex items-center gap-2 rounded-2xl border border-white/10 bg-white/[0.04] p-3 text-[10px] text-slate-300">
                <FileText className="w-4 h-4 text-cyan-200" /> Quality summary · class scores · model attention map
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="grid gap-4 md:grid-cols-3">
        {[
          { icon: Eye, title: 'Check image quality', text: 'Review sharpness, brightness, contrast, and capture artifacts before interpreting a model result.', color: 'text-sky-700 bg-sky-50' },
          { icon: ScanSearch, title: 'See model attention', text: 'Explore the predicted class scores and Grad-CAM map as visual aids, not verified tumor boundaries.', color: 'text-violet-700 bg-violet-50' },
          { icon: FileText, title: 'Keep a review record', text: 'Save patient metadata with the screening record and export a PDF for research documentation.', color: 'text-emerald-700 bg-emerald-50' },
        ].map(({ icon: Icon, title, text, color }) => (
          <article key={title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:p-6">
            <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${color}`}><Icon className="w-5 h-5" /></div>
            <h2 className="mt-4 text-sm font-bold text-slate-900">{title}</h2>
            <p className="mt-2 text-xs leading-5 text-slate-600">{text}</p>
          </article>
        ))}
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-blue-700">Simple workflow</p>
            <h2 className="mt-2 text-xl font-bold tracking-tight text-slate-900">From image to informed review</h2>
          </div>
          <button onClick={onNavigateUpload} className="inline-flex items-center gap-2 text-xs font-bold text-blue-700 hover:text-blue-900">Go to upload <ArrowRight className="w-3.5 h-3.5" /></button>
        </div>
        <div className="mt-6 grid gap-3 md:grid-cols-3">
          {steps.map((step) => (
            <div key={step.number} className="rounded-xl bg-slate-50 p-4 sm:p-5">
              <span className="text-xs font-bold tracking-wider text-blue-700">{step.number}</span>
              <h3 className="mt-3 text-sm font-bold text-slate-900">{step.title}</h3>
              <p className="mt-1.5 text-xs leading-5 text-slate-600">{step.text}</p>
            </div>
          ))}
        </div>
      </section>

      <aside className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-amber-950 sm:p-5">
        <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
        <div>
          <p className="text-xs font-bold">Research screening aid only</p>
          <p className="mt-1 text-xs leading-5 text-amber-900">EMETS is investigational and not a diagnostic device. Model scores and attention maps can be wrong; all findings require independent review by a qualified eye care professional.</p>
        </div>
      </aside>
    </div>
  );
}
