import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowRight,
  ChevronRight,
  FileDown,
  FileImage,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  Lock,
  RefreshCw,
  RotateCw,
  Scissors,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import { ImageExamToolsWorkspace } from '../../components/tools/ImageExamToolsWorkspace';
import { PdfToolsWorkspace } from '../../components/tools/PdfToolsWorkspace';
import {
  isValidToolId,
  TOOLS_CATALOG,
  type ToolCategory,
  type ToolId,
} from '../../data/toolsCatalog';
import { applyPageSeo } from '../../utils/seo';

function getToolIcon(id: ToolId) {
  switch (id) {
    case 'jpg-to-pdf':
      return FileImage;
    case 'pdf-to-jpg':
      return ImageIcon;
    case 'merge-pdf':
      return FilePlus2;
    case 'split-pdf':
      return Scissors;
    case 'compress-pdf':
      return FileDown;
    case 'organize-pdf':
      return RotateCw;
    case 'image-compress':
      return SlidersHorizontal;
    case 'photo-resizer':
      return FileSpreadsheet;
    case 'image-converter':
      return RefreshCw;
    default:
      return FileText;
  }
}

export function ToolsPage() {
  const { toolSlug } = useParams<{ toolSlug?: string }>();
  const navigate = useNavigate();

  const activeToolId: ToolId = isValidToolId(toolSlug) ? toolSlug : 'jpg-to-pdf';
  const [categoryFilter, setCategoryFilter] = useState<'all' | ToolCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const activeTool = useMemo(
    () => TOOLS_CATALOG.find((t) => t.id === activeToolId) || TOOLS_CATALOG[0],
    [activeToolId]
  );

  useEffect(() => {
    applyPageSeo({
      title: `${activeTool.titleEn} (${activeTool.titleHi}) – MP SARKARI UPDATE`,
      description: `${activeTool.shortDescHi} JPG to PDF, PDF Merge, Split, Compress, Exam Photo व Signature Resizer सभी मुफ्त ऑनलाइन टूल्स।`,
      keywords:
        'JPG to PDF, PDF to JPG, Merge PDF, Split PDF, Compress PDF, MPESB Photo Resizer, SSC Photo Date Stamp, Image KB Compressor',
    });
  }, [activeTool]);

  const filteredTools = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return TOOLS_CATALOG.filter((tool) => {
      if (categoryFilter !== 'all' && tool.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        tool.titleEn.toLowerCase().includes(q) ||
        tool.titleHi.toLowerCase().includes(q) ||
        tool.shortDescHi.toLowerCase().includes(q) ||
        tool.badgeText.toLowerCase().includes(q)
      );
    });
  }, [categoryFilter, searchQuery]);

  const ActiveIcon = getToolIcon(activeTool.id);

  return (
    <main className="bg-slate-50 min-h-screen py-6 sm:py-8">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 space-y-6">
        {/* Top Breadcrumb + Utility Header */}
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1.5">
            <nav aria-label="ब्रेडक्रम्ब" className="flex items-center gap-1.5 text-xs text-slate-500">
              <Link to="/" className="hover:text-[#0b1f3b] font-medium">
                होम
              </Link>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              <Link to="/tools" className="hover:text-[#0b1f3b] font-medium">
                PDF व फोटो टूल्स
              </Link>
              <ChevronRight className="w-3.5 h-3.5 text-slate-400" />
              <span className="text-slate-900 font-semibold">{activeTool.titleEn}</span>
            </nav>

            <h1 className="text-xl sm:text-2xl font-extrabold text-slate-900 tracking-tight">
              दस्तावेज़, PDF व परीक्षा फॉर्म फोटो टूल्स
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-emerald-700 shrink-0" />
              <span>
                100% ब्राउज़र-आधारित प्रोसेसिंग — आपकी मार्कशीट, फोटो या PDF किसी सर्वर पर अपलोड नहीं होती।
              </span>
            </p>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
            <div className="relative w-full sm:w-60">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="टूल खोजें (जैसे PDF, KB)..."
                aria-label="टूल खोजें"
                className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg text-slate-900 focus:outline-none focus:ring-2 focus:ring-[#0b1f3b]"
              />
            </div>

            <div className="flex items-center bg-slate-100 p-1 rounded-lg border border-slate-200 shrink-0">
              {[
                { id: 'all', label: 'सभी (9)' },
                { id: 'pdf', label: 'PDF (6)' },
                { id: 'image', label: 'फोटो/फॉर्म (3)' },
              ].map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategoryFilter(tab.id as 'all' | ToolCategory)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    categoryFilter === tab.id
                      ? 'bg-white text-[#0b1f3b] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Workspace Canvas: Sidebar Tool Switcher + Active Tool Area */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Navigation List */}
          <aside className="lg:col-span-4 xl:col-span-3 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-4 py-3 bg-[#0b1f3b] text-white flex items-center justify-between">
              <h2 className="text-xs sm:text-sm font-bold">सभी उपयोगी टूल्स</h2>
              <span className="text-[11px] text-amber-300 font-tabular">
                {filteredTools.length} उपलब्ध
              </span>
            </div>

            {filteredTools.length === 0 ? (
              <div className="p-5 text-center space-y-2">
                <p className="text-xs font-semibold text-slate-700">कोई मिलता-जुलता टूल नहीं मिला।</p>
                <button
                  type="button"
                  onClick={() => {
                    setCategoryFilter('all');
                    setSearchQuery('');
                  }}
                  className="text-xs font-bold text-[#0b1f3b] underline cursor-pointer"
                >
                  सभी टूल्स दिखाएं
                </button>
              </div>
            ) : (
              <div className="divide-y divide-slate-100 max-h-[60vh] lg:max-h-none overflow-y-auto">
                {filteredTools.map((tool) => {
                  const Icon = getToolIcon(tool.id);
                  const isActive = tool.id === activeTool.id;
                  return (
                    <button
                      key={tool.id}
                      type="button"
                      onClick={() => navigate(`/tools/${tool.id}`)}
                      className={`w-full text-left px-4 py-3 flex items-start gap-3 transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-blue-50/90 text-[#0b1f3b]'
                          : 'bg-white hover:bg-slate-50 text-slate-800'
                      }`}
                    >
                      <div
                        className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                          isActive
                            ? 'bg-[#0b1f3b] text-amber-300'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs sm:text-sm font-bold truncate">
                            {tool.titleEn}
                          </span>
                          <span className="text-[10px] font-semibold text-slate-500 shrink-0">
                            {tool.category === 'pdf' ? 'PDF' : 'Image'}
                          </span>
                        </div>
                        <p className="text-xs font-medium text-slate-700 mt-0.5 truncate">
                          {tool.titleHi}
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5 line-clamp-1">
                          {tool.badgeText}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </aside>

          {/* Main Active Workspace */}
          <section className="lg:col-span-8 xl:col-span-9 space-y-6">
            <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-6">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-200">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#0b1f3b] text-amber-300 flex items-center justify-center shrink-0">
                    <ActiveIcon className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                      <span className="font-bold text-[#0b1f3b]">{activeTool.titleEn}</span>
                      <span aria-hidden="true">·</span>
                      <span>{activeTool.badgeText}</span>
                    </div>
                    <h2 className="text-lg sm:text-xl font-extrabold text-slate-900 mt-0.5">
                      {activeTool.titleHi}
                    </h2>
                    <p className="text-xs sm:text-sm text-slate-600 mt-1">
                      {activeTool.shortDescHi}
                    </p>
                  </div>
                </div>
              </div>

              {activeTool.category === 'pdf' ? (
                <PdfToolsWorkspace key={activeTool.id} toolId={activeTool.id} />
              ) : (
                <ImageExamToolsWorkspace key={activeTool.id} toolId={activeTool.id} />
              )}
            </div>

            {/* Quick All-Tools Grid for Easy Switching */}
            <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  सरकारी फॉर्म भरने के अन्य उपयोगी टूल्स
                </h3>
                <Link
                  to="/category/mp-government-jobs"
                  className="text-xs font-semibold text-[#0b1f3b] hover:underline inline-flex items-center gap-1 whitespace-nowrap"
                >
                  <span>ताजा भर्ती देखें</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Link>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {TOOLS_CATALOG.filter((t) => t.id !== activeTool.id).map((tool) => {
                  const Icon = getToolIcon(tool.id);
                  return (
                    <Link
                      key={tool.id}
                      to={`/tools/${tool.id}`}
                      className="p-3.5 rounded-xl border border-slate-200 hover:border-[#0b1f3b] bg-slate-50/70 hover:bg-white transition-colors flex items-start gap-3"
                    >
                      <div className="w-8 h-8 rounded-lg bg-white border border-slate-200 text-[#0b1f3b] flex items-center justify-center shrink-0">
                        <Icon className="w-4 h-4" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 truncate">{tool.titleEn}</p>
                        <p className="text-[11px] font-medium text-slate-700 truncate">
                          {tool.titleHi}
                        </p>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </div>
          </section>
        </div>
      </div>
    </main>
  );
}
