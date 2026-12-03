import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Download,
  FileArchive,
  FilePlus2,
  FileText,
  Image as ImageIcon,
  RotateCw,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import type { ToolId } from '../../data/toolsCatalog';
import {
  compressPdf,
  createZipFromItems,
  formatBytes,
  getPdfPageCount,
  imagesToPdf,
  mergePdfs,
  organizePdfPages,
  parsePageRange,
  pdfToImages,
  renderPdfThumbnails,
  splitPdf,
  stripExtension,
  triggerDownload,
  type PdfMarginPreset,
  type PdfOrientation,
  type PdfPageSizePreset,
} from '../../utils/pdfImageTools';

interface FileWithPreview {
  id: string;
  file: File;
  previewUrl?: string;
  pageCount?: number;
}

function makeId() {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function DropZone({
  accept,
  multiple,
  label,
  hint,
  onFiles,
}: {
  accept: string;
  multiple?: boolean;
  label: string;
  hint: string;
  onFiles: (files: File[]) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  const handleFiles = (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;
    onFiles(Array.from(fileList));
    if (inputRef.current) inputRef.current.value = '';
  };

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragging(false);
        handleFiles(e.dataTransfer.files);
      }}
      onClick={() => inputRef.current?.click()}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
      className={`border-2 border-dashed rounded-xl p-6 sm:p-8 text-center cursor-pointer transition-colors ${
        dragging
          ? 'border-[#0b1f3b] bg-blue-50/70'
          : 'border-slate-300 bg-slate-50 hover:border-[#0b1f3b] hover:bg-slate-100/70'
      }`}
    >
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        multiple={multiple}
        onChange={(e) => handleFiles(e.target.files)}
        className="hidden"
      />
      <div className="w-11 h-11 rounded-lg bg-[#0b1f3b] text-amber-300 flex items-center justify-center mx-auto mb-3">
        <Upload className="w-5 h-5" />
      </div>
      <p className="text-sm font-bold text-slate-900">{label}</p>
      <p className="text-xs text-slate-500 mt-1">{hint}</p>
    </div>
  );
}

/* 1. JPG / PNG / WebP to PDF */
function JpgToPdfWorkspace() {
  const [items, setItems] = useState<FileWithPreview[]>([]);
  const [pageSize, setPageSize] = useState<PdfPageSizePreset>('a4');
  const [orientation, setOrientation] = useState<PdfOrientation>('auto');
  const [margin, setMargin] = useState<PdfMarginPreset>('small');
  const [quality, setQuality] = useState<'original' | 'high' | 'compact'>('high');
  const [outputName, setOutputName] = useState('mp-sarkari-documents');
  const [processing, setProcessing] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    return () => {
      items.forEach((it) => {
        if (it.previewUrl) URL.revokeObjectURL(it.previewUrl);
      });
    };
  }, [items]);

  const addImages = (files: File[]) => {
    setError('');
    setResultBlob(null);
    const valid = files.filter((f) => f.type.startsWith('image/'));
    if (valid.length === 0) {
      setError('कृपया केवल JPG, PNG या WebP फोटो चुनें।');
      return;
    }
    const mapped: FileWithPreview[] = valid.map((f) => ({
      id: makeId(),
      file: f,
      previewUrl: URL.createObjectURL(f),
    }));
    setItems((prev) => [...prev, ...mapped]);
  };

  const moveItem = (index: number, dir: -1 | 1) => {
    const nextIdx = index + dir;
    if (nextIdx < 0 || nextIdx >= items.length) return;
    setResultBlob(null);
    setItems((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, moved);
      return copy;
    });
  };

  const removeItem = (id: string) => {
    setResultBlob(null);
    setItems((prev) => {
      const target = prev.find((x) => x.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((x) => x.id !== id);
    });
  };

  const handleGenerate = async () => {
    setError('');
    setProcessing(true);
    setProgressText('PDF तैयार हो रही है...');
    try {
      const blob = await imagesToPdf(
        items.map((x) => x.file),
        {
          pageSize,
          orientation,
          margin,
          quality,
          onProgress: (done, total) => setProgressText(`पेज ${done} / ${total} जोड़ा गया...`),
        }
      );
      setResultBlob(blob);
      const safeName = (outputName.trim() || 'documents').replace(/\.pdf$/i, '');
      triggerDownload(blob, `${safeName}.pdf`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF बनाने में त्रुटि हुई।');
    } finally {
      setProcessing(false);
      setProgressText('');
    }
  };

  return (
    <div className="space-y-6">
      <DropZone
        accept="image/jpeg,image/jpg,image/png,image/webp"
        multiple
        label="JPG, PNG या WebP फोटो यहाँ चुनें या ड्रॉप करें"
        hint="एक साथ कई मार्कशीट, आधार कार्ड या दस्तावेज़ फोटो जोड़ सकते हैं"
        onFiles={addImages}
      />

      {items.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-8 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-sm font-bold text-slate-900 font-tabular">
                चुनी गई फोटो ({items.length})
              </p>
              <button
                type="button"
                onClick={() => {
                  items.forEach((i) => i.previewUrl && URL.revokeObjectURL(i.previewUrl));
                  setItems([]);
                  setResultBlob(null);
                }}
                className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
              >
                सभी हटाएं
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {items.map((item, idx) => (
                <div
                  key={item.id}
                  className="bg-white border border-slate-200 rounded-xl p-3 flex items-center gap-3"
                >
                  <img
                    src={item.previewUrl}
                    alt={item.file.name}
                    className="w-14 h-16 object-cover rounded-lg border border-slate-200 bg-slate-50 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      {idx + 1}. {item.file.name}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5 font-tabular">
                      {formatBytes(item.file.size)}
                    </p>
                  </div>
                  <div className="flex flex-col gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => moveItem(idx, -1)}
                      disabled={idx === 0}
                      aria-label="ऊपर ले जाएं"
                      className="p-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveItem(idx, 1)}
                      disabled={idx === items.length - 1}
                      aria-label="नीचे ले जाएं"
                      className="p-1 rounded border border-slate-200 text-slate-600 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    aria-label="हटाएं"
                    className="p-1.5 rounded border border-red-200 text-red-600 hover:bg-red-50 shrink-0 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:col-span-4 bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">PDF सेटिंग्स</h3>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 block">पेज साइज</label>
              <select
                value={pageSize}
                onChange={(e) => setPageSize(e.target.value as PdfPageSizePreset)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="a4">A4 (सरकारी दस्तावेज़ मानक)</option>
                <option value="letter">Letter</option>
                <option value="fit">फोटो के बराबर (Fit to Image)</option>
              </select>
            </div>

            {pageSize !== 'fit' && (
              <>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 block">ओरिएंटेशन</label>
                  <select
                    value={orientation}
                    onChange={(e) => setOrientation(e.target.value as PdfOrientation)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="auto">ऑटो (फोटो के अनुसार)</option>
                    <option value="portrait">सीधा (Portrait)</option>
                    <option value="landscape">आड़ा (Landscape)</option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-slate-700 block">मार्जिन</label>
                  <select
                    value={margin}
                    onChange={(e) => setMargin(e.target.value as PdfMarginPreset)}
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                  >
                    <option value="none">कोई मार्जिन नहीं (Full Bleed)</option>
                    <option value="small">कम मार्जिन</option>
                    <option value="normal">सामान्य मार्जिन</option>
                  </select>
                </div>
              </>
            )}

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 block">PDF क्वालिटी</label>
              <select
                value={quality}
                onChange={(e) => setQuality(e.target.value as 'original' | 'high' | 'compact')}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="high">हाई क्वालिटी (संतुलित)</option>
                <option value="compact">छोटी फाइल (फॉर्म अपलोड हेतु)</option>
                <option value="original">ओरिजिनल (बिना बदलाव)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 block">फाइल का नाम</label>
              <input
                type="text"
                value={outputName}
                onChange={(e) => setOutputName(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              />
            </div>

            <button
              type="button"
              disabled={processing}
              onClick={handleGenerate}
              className="w-full py-2.5 px-4 rounded-lg bg-[#0b1f3b] hover:bg-blue-900 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              <span>{processing ? progressText || 'बना रहे हैं...' : 'PDF बनाएं व डाउनलोड करें'}</span>
            </button>

            {resultBlob && (
              <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 flex items-center justify-between gap-2">
                <span className="font-semibold font-tabular">
                  तैयार PDF: {formatBytes(resultBlob.size)}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    triggerDownload(
                      resultBlob,
                      `${(outputName.trim() || 'documents').replace(/\.pdf$/i, '')}.pdf`
                    )
                  }
                  className="font-bold underline cursor-pointer"
                >
                  फिर डाउनलोड
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {error && (
        <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
          {error}
        </p>
      )}
    </div>
  );
}

/* 2. PDF to JPG / PNG */
function PdfToJpgWorkspace() {
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [totalPages, setTotalPages] = useState(0);
  const [rangeText, setRangeText] = useState('');
  const [format, setFormat] = useState<'jpeg' | 'png'>('jpeg');
  const [scale, setScale] = useState<number>(1.5);
  const [processing, setProcessing] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [outputs, setOutputs] = useState<
    { pageNumber: number; blob: Blob; previewUrl: string; filename: string }[]
  >([]);
  const [error, setError] = useState('');

  useEffect(() => {
    return () => {
      outputs.forEach((o) => URL.revokeObjectURL(o.previewUrl));
    };
  }, [outputs]);

  const handleSelectPdf = async (files: File[]) => {
    setError('');
    outputs.forEach((o) => URL.revokeObjectURL(o.previewUrl));
    setOutputs([]);
    const file = files[0];
    if (!file || (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name))) {
      setError('कृपया मान्य PDF फाइल चुनें।');
      return;
    }
    try {
      const count = await getPdfPageCount(file);
      setPdfFile(file);
      setTotalPages(count);
      setRangeText(`1-${count}`);
    } catch {
      setError('यह PDF खोली नहीं जा सकी (पासवर्ड सुरक्षित या क्षतिग्रस्त फाइल)।');
    }
  };

  const handleConvert = async () => {
    if (!pdfFile) return;
    setError('');
    outputs.forEach((o) => URL.revokeObjectURL(o.previewUrl));
    setOutputs([]);
    setProcessing(true);
    try {
      const pages = parsePageRange(rangeText, totalPages);
      const rendered = await pdfToImages(pdfFile, {
        pages,
        format,
        scale,
        quality: 0.92,
        onProgress: (done, total) => setProgressText(`पेज ${done} / ${total} कन्वर्ट हो रहा है...`),
      });
      setOutputs(rendered);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF से फोटो कन्वर्ट करने में त्रुटि हुई।');
    } finally {
      setProcessing(false);
      setProgressText('');
    }
  };

  const handleDownloadZip = async () => {
    if (!pdfFile || outputs.length === 0) return;
    const zipBlob = await createZipFromItems(
      outputs.map((o) => ({ filename: o.filename, blob: o.blob }))
    );
    triggerDownload(zipBlob, `${stripExtension(pdfFile.name)}_images.zip`);
  };

  return (
    <div className="space-y-6">
      <DropZone
        accept="application/pdf,.pdf"
        label="PDF फाइल यहाँ चुनें या ड्रॉप करें"
        hint="मार्कशीट, नोटिफिकेशन या फॉर्म PDF के सभी पेज फोटो में बदलें"
        onFiles={handleSelectPdf}
      />

      {pdfFile && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div>
              <p className="text-sm font-bold text-slate-900">{pdfFile.name}</p>
              <p className="text-xs text-slate-500 font-tabular">
                कुल पेज: {totalPages} · साइज: {formatBytes(pdfFile.size)}
              </p>
            </div>
            <button
              type="button"
              onClick={handleConvert}
              disabled={processing}
              className="px-4 py-2 rounded-lg bg-[#0b1f3b] hover:bg-blue-900 text-white text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <ImageIcon className="w-4 h-4" />
              <span>{processing ? progressText : 'इमेज में बदलें'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">
                पेज नंबर (जैसे 1-3, 5)
              </label>
              <input
                type="text"
                value={rangeText}
                onChange={(e) => setRangeText(e.target.value)}
                placeholder={`1-${totalPages}`}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg font-tabular"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">आउटपुट फॉर्मेट</label>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as 'jpeg' | 'png')}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="jpeg">JPG (छोटी फाइल)</option>
                <option value="png">PNG (बिना लॉस / स्पष्ट टेक्स्ट)</option>
              </select>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">रिज़ॉल्यूशन क्वालिटी</label>
              <select
                value={scale}
                onChange={(e) => setScale(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value={1}>सामान्य (1x तेज़)</option>
                <option value={1.5}>स्टैंडर्ड (1.5x अनुशंसित)</option>
                <option value={2}>HD प्रिंट क्वालिटी (2x)</option>
              </select>
            </div>
          </div>
        </div>
      )}

      {outputs.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm font-bold text-slate-900 font-tabular">
              तैयार इमेज ({outputs.length} पेज)
            </p>
            {outputs.length > 1 && (
              <button
                type="button"
                onClick={handleDownloadZip}
                className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <FileArchive className="w-4 h-4" />
                <span>सभी एक साथ ZIP डाउनलोड करें</span>
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {outputs.map((item) => (
              <div
                key={item.pageNumber}
                className="bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col"
              >
                <div className="aspect-[3/4] bg-slate-100 overflow-hidden border-b border-slate-200">
                  <img
                    src={item.previewUrl}
                    alt={item.filename}
                    className="w-full h-full object-contain"
                  />
                </div>
                <div className="p-3 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-slate-900 truncate">
                      पेज {item.pageNumber}
                    </p>
                    <p className="text-[11px] text-slate-500 font-tabular">
                      {formatBytes(item.blob.size)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => triggerDownload(item.blob, item.filename)}
                    className="px-3 py-1.5 rounded-lg bg-[#0b1f3b] text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>डाउनलोड</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
          {error}
        </p>
      )}
    </div>
  );
}

/* 3. Merge PDF */
function MergePdfWorkspace() {
  const [pdfItems, setPdfItems] = useState<FileWithPreview[]>([]);
  const [processing, setProcessing] = useState(false);
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [error, setError] = useState('');

  const addPdfs = async (files: File[]) => {
    setError('');
    setResultBlob(null);
    const valid = files.filter((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
    if (valid.length === 0) {
      setError('कृपया केवल PDF फाइलें चुनें।');
      return;
    }

    const added: FileWithPreview[] = [];
    for (const file of valid) {
      let pageCount: number | undefined;
      try {
        pageCount = await getPdfPageCount(file);
      } catch {
        pageCount = undefined;
      }
      added.push({ id: makeId(), file, pageCount });
    }
    setPdfItems((prev) => [...prev, ...added]);
  };

  const moveItem = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= pdfItems.length) return;
    setResultBlob(null);
    setPdfItems((prev) => {
      const copy = [...prev];
      const [moved] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, moved);
      return copy;
    });
  };

  const handleMerge = async () => {
    setError('');
    setProcessing(true);
    try {
      const merged = await mergePdfs(pdfItems.map((x) => x.file));
      setResultBlob(merged);
      triggerDownload(merged, 'merged-documents.pdf');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF मर्ज करने में त्रुटि हुई।');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <DropZone
        accept="application/pdf,.pdf"
        multiple
        label="जोड़ने के लिए 2 या अधिक PDF फाइलें चुनें"
        hint="10वीं/12वीं मार्कशीट, जाति/निवास प्रमाणपत्र आदि को एक PDF में जोड़ें"
        onFiles={addPdfs}
      />

      {pdfItems.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold text-slate-900 font-tabular">
              चुनी गई PDF फाइलें ({pdfItems.length})
            </p>
            <button
              type="button"
              onClick={() => {
                setPdfItems([]);
                setResultBlob(null);
              }}
              className="text-xs font-semibold text-red-700 hover:underline cursor-pointer"
            >
              सूची साफ करें
            </button>
          </div>

          <div className="divide-y divide-slate-200 border border-slate-200 rounded-xl bg-white overflow-hidden">
            {pdfItems.map((item, idx) => (
              <div key={item.id} className="p-3.5 flex items-center gap-3">
                <span className="w-8 h-8 rounded-lg bg-blue-50 text-[#0b1f3b] font-bold text-xs flex items-center justify-center shrink-0 font-tabular">
                  {idx + 1}
                </span>
                <FileText className="w-5 h-5 text-red-600 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                    {item.file.name}
                  </p>
                  <p className="text-[11px] text-slate-500 font-tabular">
                    {formatBytes(item.file.size)}
                    {item.pageCount ? ` · ${item.pageCount} पेज` : ''}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => moveItem(idx, -1)}
                    disabled={idx === 0}
                    className="p-1.5 rounded border border-slate-200 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => moveItem(idx, 1)}
                    disabled={idx === pdfItems.length - 1}
                    className="p-1.5 rounded border border-slate-200 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                  >
                    <ArrowDown className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setResultBlob(null);
                      setPdfItems((prev) => prev.filter((x) => x.id !== item.id));
                    }}
                    className="p-1.5 rounded border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
            <div className="text-xs text-slate-600 font-tabular">
              {resultBlob ? (
                <span className="font-bold text-emerald-700">
                  मर्ज की गई PDF तैयार: {formatBytes(resultBlob.size)}
                </span>
              ) : (
                <span>क्रम बदलने के लिए तीर बटन का उपयोग करें।</span>
              )}
            </div>
            <button
              type="button"
              disabled={processing || pdfItems.length < 2}
              onClick={handleMerge}
              className="px-5 py-2.5 rounded-lg bg-[#0b1f3b] hover:bg-blue-900 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <FilePlus2 className="w-4 h-4" />
              <span>{processing ? 'जोड़ रहे हैं...' : 'सभी PDF जोड़ें व डाउनलोड करें'}</span>
            </button>
          </div>
        </div>
      )}

      {error && (
        <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
          {error}
        </p>
      )}
    </div>
  );
}

/* 4. Split / Extract PDF */
function SplitPdfWorkspace() {
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [totalPages, setTotalPages] = useState(0);
  const [previews, setPreviews] = useState<{ pageNumber: number; dataUrl: string }[]>([]);
  const [mode, setMode] = useState<'extract' | 'each'>('extract');
  const [rangeText, setRangeText] = useState('');
  const [loadingThumbs, setLoadingThumbs] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState('');

  const handleSelectPdf = async (files: File[]) => {
    setError('');
    const file = files[0];
    if (!file || (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name))) {
      setError('कृपया मान्य PDF फाइल चुनें।');
      return;
    }
    setLoadingThumbs(true);
    try {
      const rendered = await renderPdfThumbnails(file, 36, 0.35);
      setPdfFile(file);
      setTotalPages(rendered.totalPages);
      setPreviews(rendered.previews);
      setRangeText(`1-${Math.min(2, rendered.totalPages)}`);
    } catch {
      setError('PDF लोड नहीं हो सकी।');
    } finally {
      setLoadingThumbs(false);
    }
  };

  const handleSplit = async () => {
    if (!pdfFile) return;
    setError('');
    setProcessing(true);
    try {
      const pages = parsePageRange(rangeText, totalPages);
      const res = await splitPdf(pdfFile, mode, pages);
      if (res.singleBlob) {
        triggerDownload(res.singleBlob, `${stripExtension(pdfFile.name)}_extracted.pdf`);
      } else if (res.zipItems) {
        if (res.zipItems.length === 1) {
          triggerDownload(res.zipItems[0].blob, res.zipItems[0].filename);
        } else {
          const zip = await createZipFromItems(res.zipItems);
          triggerDownload(zip, `${stripExtension(pdfFile.name)}_split_pages.zip`);
        }
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF विभाजित करने में त्रुटि हुई।');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <DropZone
        accept="application/pdf,.pdf"
        label="PDF फाइल चुनें जिसके पेज अलग करने हैं"
        hint="पसंदीदा पेज निकालकर नई PDF बनाएं या हर पेज की अलग PDF (ZIP) डाउनलोड करें"
        onFiles={handleSelectPdf}
      />

      {loadingThumbs && (
        <p className="text-xs font-semibold text-slate-600">पेज प्रीव्यू लोड हो रहे हैं...</p>
      )}

      {pdfFile && (
        <div className="space-y-5">
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <p className="text-sm font-bold text-slate-900">{pdfFile.name}</p>
                <p className="text-xs text-slate-500 font-tabular">
                  कुल पेज: {totalPages} · {formatBytes(pdfFile.size)}
                </p>
              </div>
              <button
                type="button"
                disabled={processing}
                onClick={handleSplit}
                className="px-4 py-2 rounded-lg bg-[#0b1f3b] hover:bg-blue-900 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <Download className="w-4 h-4" />
                <span>{processing ? 'प्रोसेस हो रहा है...' : 'PDF तैयार करें व डाउनलोड करें'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 block">मोड चुनें</label>
                <select
                  value={mode}
                  onChange={(e) => setMode(e.target.value as 'extract' | 'each')}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  <option value="extract">चुने हुए पेज मिलाकर 1 नई PDF बनाएं</option>
                  <option value="each">हर पेज की अलग-अलग PDF (ZIP) बनाएं</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 block">
                  पेज रेंज (जैसे 1-3, 5 या खाली छोड़ें सभी के लिए)
                </label>
                <input
                  type="text"
                  value={rangeText}
                  onChange={(e) => setRangeText(e.target.value)}
                  placeholder={`1-${totalPages}`}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg font-tabular"
                />
              </div>
            </div>
          </div>

          {previews.length > 0 && (
            <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
              {previews.map((p) => {
                const selectedSet = new Set(parsePageRange(rangeText, totalPages));
                const active = selectedSet.has(p.pageNumber);
                return (
                  <button
                    key={p.pageNumber}
                    type="button"
                    onClick={() => {
                      const next = new Set(selectedSet);
                      if (next.has(p.pageNumber)) next.delete(p.pageNumber);
                      else next.add(p.pageNumber);
                      setRangeText(
                        Array.from(next)
                          .sort((a, b) => a - b)
                          .join(', ')
                      );
                    }}
                    className={`rounded-lg border overflow-hidden text-left cursor-pointer transition-colors ${
                      active ? 'border-[#0b1f3b] ring-2 ring-[#0b1f3b]/25' : 'border-slate-200 opacity-65'
                    }`}
                  >
                    <img
                      src={p.dataUrl}
                      alt={`पेज ${p.pageNumber}`}
                      className="w-full aspect-[3/4] object-contain bg-white"
                    />
                    <div className="px-2 py-1 bg-slate-50 border-t border-slate-200 text-[11px] font-bold text-slate-800 text-center font-tabular">
                      पेज {p.pageNumber}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {error && (
        <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
          {error}
        </p>
      )}
    </div>
  );
}

/* 5. Compress PDF */
function CompressPdfWorkspace() {
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [totalPages, setTotalPages] = useState(0);
  const [level, setLevel] = useState<'strong' | 'balanced' | 'high' | 'custom'>('balanced');
  const [customQuality, setCustomQuality] = useState(65);
  const [customScale, setCustomScale] = useState(1.3);
  const [processing, setProcessing] = useState(false);
  const [progressText, setProgressText] = useState('');
  const [resultBlob, setResultBlob] = useState<Blob | null>(null);
  const [error, setError] = useState('');

  const handleSelect = async (files: File[]) => {
    setError('');
    setResultBlob(null);
    const file = files[0];
    if (!file || (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name))) {
      setError('कृपया मान्य PDF फाइल चुनें।');
      return;
    }
    try {
      const count = await getPdfPageCount(file);
      setPdfFile(file);
      setTotalPages(count);
    } catch {
      setError('PDF पढ़ी नहीं जा सकी।');
    }
  };

  const handleCompress = async () => {
    if (!pdfFile) return;
    setError('');
    setProcessing(true);
    try {
      const out = await compressPdf(pdfFile, {
        mode: level,
        customScale,
        customQuality: customQuality / 100,
        onProgress: (done, total) => setProgressText(`पेज ${done} / ${total} ऑप्टिमाइज़...`),
      });
      setResultBlob(out);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF कंप्रेस करने में त्रुटि हुई।');
    } finally {
      setProcessing(false);
      setProgressText('');
    }
  };

  const savedPercent =
    pdfFile && resultBlob
      ? Math.round(((pdfFile.size - resultBlob.size) / pdfFile.size) * 100)
      : 0;

  return (
    <div className="space-y-6">
      <DropZone
        accept="application/pdf,.pdf"
        label="कंप्रेस करने के लिए PDF फाइल चुनें"
        hint="स्कैन की गई बड़ी PDF को 100 KB - 500 KB के भीतर लाएं"
        onFiles={handleSelect}
      />

      {pdfFile && (
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
            <div>
              <p className="text-sm font-bold text-slate-900">{pdfFile.name}</p>
              <p className="text-xs text-slate-500 font-tabular">
                मूल साइज: {formatBytes(pdfFile.size)} · {totalPages} पेज
              </p>
            </div>
            <button
              type="button"
              disabled={processing}
              onClick={handleCompress}
              className="px-4 py-2 rounded-lg bg-[#0b1f3b] hover:bg-blue-900 text-white text-xs sm:text-sm font-bold cursor-pointer disabled:opacity-60"
            >
              {processing ? progressText || 'कंप्रेस हो रही है...' : 'PDF कंप्रेस करें'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {[
              { id: 'strong', title: 'अधिकतम कम्प्रेशन', sub: 'सबसे कम KB (100-300 KB फॉर्म हेतु)' },
              { id: 'balanced', title: 'संतुलित (अनुशंसित)', sub: 'स्पष्ट टेक्स्ट व कम साइज' },
              { id: 'high', title: 'हाई क्लैरिटी', sub: 'हल्का कम्प्रेशन, HD दस्तावेज़' },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLevel(opt.id as 'strong' | 'balanced' | 'high')}
                className={`p-3 rounded-lg border text-left cursor-pointer transition-colors ${
                  level === opt.id
                    ? 'bg-white border-[#0b1f3b] ring-2 ring-[#0b1f3b]/20'
                    : 'bg-white border-slate-200 hover:border-slate-300'
                }`}
              >
                <p className="text-xs font-bold text-slate-900">{opt.title}</p>
                <p className="text-[11px] text-slate-500 mt-0.5">{opt.sub}</p>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLevel('custom')}
              className={`text-xs font-semibold underline cursor-pointer ${
                level === 'custom' ? 'text-[#0b1f3b]' : 'text-slate-600'
              }`}
            >
              कस्टम स्केल व क्वालिटी सेट करें
            </button>
          </div>

          {level === 'custom' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 bg-white border border-slate-200 rounded-lg p-4">
              <div>
                <label className="text-xs font-semibold text-slate-700 flex justify-between font-tabular">
                  <span>इमेज क्वालिटी</span>
                  <span>{customQuality}%</span>
                </label>
                <input
                  type="range"
                  min={25}
                  max={95}
                  value={customQuality}
                  onChange={(e) => setCustomQuality(Number(e.target.value))}
                  className="w-full mt-2"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 flex justify-between font-tabular">
                  <span>पेज रिज़ॉल्यूशन (DPI Scale)</span>
                  <span>{customScale.toFixed(2)}x</span>
                </label>
                <input
                  type="range"
                  min={0.8}
                  max={2.0}
                  step={0.1}
                  value={customScale}
                  onChange={(e) => setCustomScale(Number(e.target.value))}
                  className="w-full mt-2"
                />
              </div>
            </div>
          )}

          {resultBlob && (
            <div className="bg-white border border-emerald-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
              <div className="space-y-0.5">
                <p className="text-xs font-bold text-emerald-800">कम्प्रेशन पूर्ण हुआ</p>
                <p className="text-xs text-slate-700 font-tabular">
                  मूल: {formatBytes(pdfFile.size)} → नया साइज: <strong>{formatBytes(resultBlob.size)}</strong>
                  {savedPercent > 0 ? ` (${savedPercent}% कम)` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  triggerDownload(resultBlob, `${stripExtension(pdfFile.name)}_compressed.pdf`)
                }
                className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>कंप्रेस्ड PDF डाउनलोड करें</span>
              </button>
            </div>
          )}
        </div>
      )}

      {error && (
        <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
          {error}
        </p>
      )}
    </div>
  );
}

/* 6. Rotate / Delete PDF Pages */
function OrganizePdfWorkspace() {
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [pages, setPages] = useState<
    { pageNumber: number; dataUrl: string; rotationDeg: number; deleted: boolean }[]
  >([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSelect = async (files: File[]) => {
    setError('');
    const file = files[0];
    if (!file || (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name))) {
      setError('कृपया मान्य PDF फाइल चुनें।');
      return;
    }
    setLoading(true);
    try {
      const rendered = await renderPdfThumbnails(file, 40, 0.4);
      setPdfFile(file);
      setPages(
        rendered.previews.map((p) => ({
          pageNumber: p.pageNumber,
          dataUrl: p.dataUrl,
          rotationDeg: 0,
          deleted: false,
        }))
      );
    } catch {
      setError('PDF पेज लोड नहीं हो सके।');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!pdfFile) return;
    setError('');
    setSaving(true);
    try {
      const out = await organizePdfPages(pdfFile, pages);
      triggerDownload(out, `${stripExtension(pdfFile.name)}_edited.pdf`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'PDF सेव करने में त्रुटि हुई।');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <DropZone
        accept="application/pdf,.pdf"
        label="संपादित करने के लिए PDF चुनें"
        hint="उल्टे स्कैन किए पेज को सीधा घुमाएं या अनावश्यक पेज हटाएं"
        onFiles={handleSelect}
      />

      {loading && <p className="text-xs font-semibold text-slate-600">पेज लोड हो रहे हैं...</p>}

      {pdfFile && pages.length > 0 && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-slate-50 border border-slate-200 rounded-xl p-4">
            <div className="text-xs font-tabular text-slate-700">
              <span className="font-bold text-slate-900">{pdfFile.name}</span> · कुल {pages.length} पेज (सक्रिय:{' '}
              {pages.filter((p) => !p.deleted).length})
            </div>
            <button
              type="button"
              disabled={saving}
              onClick={handleSave}
              className="px-4 py-2 rounded-lg bg-[#0b1f3b] hover:bg-blue-900 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <Download className="w-4 h-4" />
              <span>{saving ? 'सेव हो रहा है...' : 'बदलाव सेव व डाउनलोड करें'}</span>
            </button>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
            {pages.map((p) => (
              <div
                key={p.pageNumber}
                className={`bg-white border rounded-xl overflow-hidden transition-opacity ${
                  p.deleted ? 'opacity-45 border-red-300' : 'border-slate-200'
                }`}
              >
                <div className="aspect-[3/4] bg-slate-100 flex items-center justify-center p-2 overflow-hidden">
                  <img
                    src={p.dataUrl}
                    alt={`पेज ${p.pageNumber}`}
                    style={{ transform: `rotate(${p.rotationDeg}deg)` }}
                    className="max-w-full max-h-full object-contain transition-transform"
                  />
                </div>
                <div className="p-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-1">
                  <span className="text-[11px] font-bold text-slate-800 font-tabular">
                    पेज {p.pageNumber}
                  </span>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() =>
                        setPages((prev) =>
                          prev.map((item) =>
                            item.pageNumber === p.pageNumber
                              ? { ...item, rotationDeg: (item.rotationDeg + 90) % 360 }
                              : item
                          )
                        )
                      }
                      title="90° घुमाएं"
                      className="p-1.5 rounded border border-slate-200 bg-white text-slate-700 hover:text-[#0b1f3b] cursor-pointer"
                    >
                      <RotateCw className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setPages((prev) =>
                          prev.map((item) =>
                            item.pageNumber === p.pageNumber
                              ? { ...item, deleted: !item.deleted }
                              : item
                          )
                        )
                      }
                      title={p.deleted ? 'वापस रखें' : 'पेज हटाएं'}
                      className={`p-1.5 rounded border cursor-pointer ${
                        p.deleted
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                          : 'border-red-200 bg-white text-red-600 hover:bg-red-50'
                      }`}
                    >
                      {p.deleted ? <Undo2 className="w-3.5 h-3.5" /> : <Trash2 className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {error && (
        <p className="text-xs font-semibold text-red-700 bg-red-50 border border-red-200 rounded-lg px-4 py-2.5">
          {error}
        </p>
      )}
    </div>
  );
}

export function PdfToolsWorkspace({ toolId }: { toolId: ToolId }) {
  switch (toolId) {
    case 'jpg-to-pdf':
      return <JpgToPdfWorkspace />;
    case 'pdf-to-jpg':
      return <PdfToJpgWorkspace />;
    case 'merge-pdf':
      return <MergePdfWorkspace />;
    case 'split-pdf':
      return <SplitPdfWorkspace />;
    case 'compress-pdf':
      return <CompressPdfWorkspace />;
    case 'organize-pdf':
      return <OrganizePdfWorkspace />;
    default:
      return null;
  }
}
