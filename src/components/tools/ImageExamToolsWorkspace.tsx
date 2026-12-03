import React, { useEffect, useRef, useState } from 'react';
import { Download, FileArchive, Image as ImageIcon, RefreshCw, Upload } from 'lucide-react';
import type { ToolId } from '../../data/toolsCatalog';
import {
  compressImageToTargetKb,
  convertImageFormat,
  createPhotoSignatureTemplate,
  createZipFromItems,
  formatBytes,
  resizePhotoWithStamp,
  stripExtension,
  triggerDownload,
} from '../../utils/pdfImageTools';

function SingleImageDropzone({
  label,
  hint,
  onSelect,
}: {
  label: string;
  hint: string;
  onSelect: (file: File) => void;
}) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <div
      onClick={() => ref.current?.click()}
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => {
        e.preventDefault();
        const f = e.dataTransfer.files?.[0];
        if (f && f.type.startsWith('image/')) onSelect(f);
      }}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          ref.current?.click();
        }
      }}
      className="border-2 border-dashed border-slate-300 hover:border-[#0b1f3b] bg-slate-50 hover:bg-slate-100/70 rounded-xl p-6 text-center cursor-pointer transition-colors"
    >
      <input
        ref={ref}
        type="file"
        accept="image/jpeg,image/jpg,image/png,image/webp"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onSelect(f);
          if (ref.current) ref.current.value = '';
        }}
        className="hidden"
      />
      <div className="w-10 h-10 rounded-lg bg-[#0b1f3b] text-amber-300 flex items-center justify-center mx-auto mb-2.5">
        <Upload className="w-5 h-5" />
      </div>
      <p className="text-sm font-bold text-slate-900">{label}</p>
      <p className="text-xs text-slate-500 mt-1">{hint}</p>
    </div>
  );
}

/* 7. Image Compressor & Exact KB Targeter */
function ImageCompressWorkspace() {
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [sourcePreview, setSourcePreview] = useState('');
  const [mode, setMode] = useState<'target-kb' | 'manual'>('target-kb');
  const [targetKb, setTargetKb] = useState(50);
  const [manualQuality, setManualQuality] = useState(75);
  const [maxDim, setMaxDim] = useState(1600);
  const [format, setFormat] = useState<'image/jpeg' | 'image/webp'>('image/jpeg');
  const [processing, setProcessing] = useState(false);
  const [result, setResult] = useState<{
    blob: Blob;
    width: number;
    height: number;
    previewUrl: string;
  } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    return () => {
      if (sourcePreview) URL.revokeObjectURL(sourcePreview);
      if (result?.previewUrl) URL.revokeObjectURL(result.previewUrl);
    };
  }, [sourcePreview, result]);

  const handleSelect = (file: File) => {
    setError('');
    if (sourcePreview) URL.revokeObjectURL(sourcePreview);
    if (result?.previewUrl) URL.revokeObjectURL(result.previewUrl);
    setResult(null);
    setSourceFile(file);
    setSourcePreview(URL.createObjectURL(file));
  };

  const handleCompress = async () => {
    if (!sourceFile) return;
    setError('');
    setProcessing(true);
    try {
      if (result?.previewUrl) URL.revokeObjectURL(result.previewUrl);
      const out = await compressImageToTargetKb(sourceFile, {
        mode,
        targetKb,
        manualQuality: manualQuality / 100,
        maxDimension: maxDim,
        format,
      });
      setResult(out);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'फोटो कंप्रेस नहीं हो सकी।');
    } finally {
      setProcessing(false);
    }
  };

  const outExt = format === 'image/webp' ? 'webp' : 'jpg';

  return (
    <div className="space-y-6">
      <SingleImageDropzone
        label="कंप्रेस करने के लिए फोटो या दस्तावेज़ चुनें"
        hint="20 KB, 50 KB, 100 KB या 200 KB जैसी फॉर्म साइज लिमिट के अनुसार फोटो घटाएं"
        onSelect={handleSelect}
      />

      {sourceFile && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 bg-slate-50 border border-slate-200 rounded-xl p-4 space-y-4">
            <h3 className="text-sm font-bold text-slate-900">कम्प्रेशन विकल्प</h3>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMode('target-kb')}
                className={`py-2 px-3 rounded-lg border text-xs font-bold cursor-pointer ${
                  mode === 'target-kb'
                    ? 'bg-[#0b1f3b] text-white border-[#0b1f3b]'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                निश्चित KB लक्ष्य
              </button>
              <button
                type="button"
                onClick={() => setMode('manual')}
                className={`py-2 px-3 rounded-lg border text-xs font-bold cursor-pointer ${
                  mode === 'manual'
                    ? 'bg-[#0b1f3b] text-white border-[#0b1f3b]'
                    : 'bg-white text-slate-700 border-slate-200'
                }`}
              >
                मैन्युअल क्वालिटी
              </button>
            </div>

            {mode === 'target-kb' ? (
              <div className="space-y-2.5">
                <label className="text-xs font-semibold text-slate-700 block">
                  अधिकतम फाइल साइज (KB में)
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {[20, 30, 50, 100, 200, 300].map((kb) => (
                    <button
                      key={kb}
                      type="button"
                      onClick={() => setTargetKb(kb)}
                      className={`px-2.5 py-1.5 rounded-md border text-xs font-bold font-tabular cursor-pointer ${
                        targetKb === kb
                          ? 'bg-blue-900 text-white border-blue-900'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-slate-300'
                      }`}
                    >
                      {kb} KB
                    </button>
                  ))}
                </div>
                <input
                  type="number"
                  min={5}
                  max={5000}
                  value={targetKb}
                  onChange={(e) => setTargetKb(Math.max(5, Number(e.target.value)))}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg font-tabular"
                />
              </div>
            ) : (
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-slate-700 flex justify-between font-tabular">
                  <span>क्वालिटी प्रतिशत</span>
                  <span>{manualQuality}%</span>
                </label>
                <input
                  type="range"
                  min={10}
                  max={98}
                  value={manualQuality}
                  onChange={(e) => setManualQuality(Number(e.target.value))}
                  className="w-full"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 block">अधिकतम चौड़ाई</label>
                <select
                  value={maxDim}
                  onChange={(e) => setMaxDim(Number(e.target.value))}
                  className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  <option value={0}>ओरिजिनल रखें</option>
                  <option value={800}>800 px (पासपोर्ट/साइन)</option>
                  <option value={1200}>1200 px (दस्तावेज़)</option>
                  <option value={1600}>1600 px (HD)</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 block">फॉर्मेट</label>
                <select
                  value={format}
                  onChange={(e) => setFormat(e.target.value as 'image/jpeg' | 'image/webp')}
                  className="w-full px-2.5 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                >
                  <option value="image/jpeg">JPG</option>
                  <option value="image/webp">WebP</option>
                </select>
              </div>
            </div>

            <button
              type="button"
              disabled={processing}
              onClick={handleCompress}
              className="w-full py-2.5 px-4 rounded-lg bg-[#0b1f3b] hover:bg-blue-900 text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-4 h-4 ${processing ? 'animate-spin' : ''}`} />
              <span>{processing ? 'कंप्रेस हो रहा है...' : 'फोटो कंप्रेस करें'}</span>
            </button>
          </div>

          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-slate-700">मूल फोटो</span>
                <span className="font-bold text-slate-900 font-tabular">
                  {formatBytes(sourceFile.size)}
                </span>
              </div>
              <img
                src={sourcePreview}
                alt="मूल फोटो"
                className="w-full h-56 object-contain bg-slate-50 rounded-lg border border-slate-100"
              />
            </div>

            <div className="bg-white border border-slate-200 rounded-xl p-3 space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-bold text-emerald-700">कंप्रेस्ड आउटपुट</span>
                <span className="font-bold text-emerald-800 font-tabular">
                  {result ? formatBytes(result.blob.size) : 'प्रतीक्षारत'}
                </span>
              </div>
              {result ? (
                <>
                  <img
                    src={result.previewUrl}
                    alt="कंप्रेस्ड फोटो"
                    className="w-full h-56 object-contain bg-slate-50 rounded-lg border border-slate-100"
                  />
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-slate-500 font-tabular">
                      {result.width} × {result.height} px
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        triggerDownload(
                          result.blob,
                          `${stripExtension(sourceFile.name)}_compressed.${outExt}`
                        )
                      }
                      className="px-3 py-1.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>डाउनलोड</span>
                    </button>
                  </div>
                </>
              ) : (
                <div className="w-full h-56 bg-slate-50 rounded-lg border border-dashed border-slate-200 flex items-center justify-center text-xs text-slate-400">
                  "फोटो कंप्रेस करें" पर क्लिक करें
                </div>
              )}
            </div>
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

/* 8. Exam Photo, Signature & Date-Name Stamp Resizer */
const EXAM_PRESETS = [
  { id: 'mpesb-photo', label: 'MPESB / व्यापम फोटो (276×354 px · 200 DPI)', width: 276, height: 354, kb: 50, fit: 'cover' as const },
  { id: 'mpesb-sign', label: 'MPESB / व्यापम हस्ताक्षर (200×80 px)', width: 200, height: 80, kb: 30, fit: 'contain' as const },
  { id: 'ssc-photo', label: 'SSC फोटो (350×450 px · 3.5×4.5 cm)', width: 350, height: 450, kb: 50, fit: 'cover' as const },
  { id: 'ssc-sign', label: 'SSC हस्ताक्षर (400×200 px · 4×2 cm)', width: 400, height: 200, kb: 20, fit: 'contain' as const },
  { id: 'upsc-photo', label: 'UPSC फोटो (350×350 px)', width: 350, height: 350, kb: 100, fit: 'cover' as const },
  { id: 'passport', label: 'पासपोर्ट साइज HD (413×531 px · 300 DPI)', width: 413, height: 531, kb: 100, fit: 'cover' as const },
  { id: 'custom', label: 'कस्टम चौड़ाई × ऊँचाई (px)', width: 300, height: 400, kb: 50, fit: 'contain' as const },
];

function PhotoResizerWorkspace() {
  const [sourceFile, setSourceFile] = useState<File | null>(null);
  const [presetId, setPresetId] = useState('mpesb-photo');
  const [width, setWidth] = useState(276);
  const [height, setHeight] = useState(354);
  const [fitMode, setFitMode] = useState<'cover' | 'contain'>('cover');
  const [targetMaxKb, setTargetMaxKb] = useState(50);
  const [addStamp, setAddStamp] = useState(true);
  const [candidateName, setCandidateName] = useState('');
  const [photoDate, setPhotoDate] = useState(() => {
    const now = new Date();
    const dd = String(now.getDate()).padStart(2, '0');
    const mm = String(now.getMonth() + 1).padStart(2, '0');
    const yyyy = now.getFullYear();
    return `${dd}-${mm}-${yyyy}`;
  });
  const [processing, setProcessing] = useState(false);
  const [output, setOutput] = useState<{
    blob: Blob;
    previewUrl: string;
    width: number;
    height: number;
  } | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    return () => {
      if (output?.previewUrl) URL.revokeObjectURL(output.previewUrl);
    };
  }, [output]);

  const applyPreset = (id: string) => {
    setPresetId(id);
    const found = EXAM_PRESETS.find((p) => p.id === id);
    if (!found) return;
    setWidth(found.width);
    setHeight(found.height);
    setTargetMaxKb(found.kb);
    setFitMode(found.fit);
    if (id.includes('sign')) setAddStamp(false);
  };

  const handleGenerate = async () => {
    if (!sourceFile) return;
    setError('');
    setProcessing(true);
    try {
      if (output?.previewUrl) URL.revokeObjectURL(output.previewUrl);
      const res = await resizePhotoWithStamp(sourceFile, {
        width,
        height,
        fitMode,
        addStamp,
        candidateName,
        photoDate,
        targetMaxKb,
      });
      setOutput(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'फोटो रीसाइज करने में त्रुटि हुई।');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <SingleImageDropzone
        label="पासपोर्ट फोटो या हस्ताक्षर (Signature) अपलोड करें"
        hint="MPESB, SSC, UPSC, Railway व अन्य सरकारी फॉर्म के सही पिक्सेल व नाम-तारीख पट्टी बनाएं"
        onSelect={(f) => {
          setSourceFile(f);
          if (output?.previewUrl) URL.revokeObjectURL(output.previewUrl);
          setOutput(null);
        }}
      />

      {sourceFile && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-5 space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-slate-700 block">परीक्षा / फॉर्म प्रीसेट</label>
              <select
                value={presetId}
                onChange={(e) => applyPreset(e.target.value)}
                className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg font-medium"
              >
                {EXAM_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 block">चौड़ाई (px)</label>
                <input
                  type="number"
                  min={40}
                  max={2500}
                  value={width}
                  onChange={(e) => {
                    setPresetId('custom');
                    setWidth(Number(e.target.value));
                  }}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg font-tabular"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 block">ऊँचाई (px)</label>
                <input
                  type="number"
                  min={40}
                  max={2500}
                  value={height}
                  onChange={(e) => {
                    setPresetId('custom');
                    setHeight(Number(e.target.value));
                  }}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg font-tabular"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700 block">अधिकतम KB (0 = सीमा नहीं)</label>
                <input
                  type="number"
                  min={0}
                  max={2000}
                  value={targetMaxKb}
                  onChange={(e) => setTargetMaxKb(Math.max(0, Number(e.target.value)))}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg font-tabular"
                />
              </div>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-3.5 space-y-3">
              <label className="flex items-center gap-2 text-xs font-bold text-slate-900 cursor-pointer">
                <input
                  type="checkbox"
                  checked={addStamp}
                  onChange={(e) => setAddStamp(e.target.checked)}
                  className="rounded border-slate-300"
                />
                <span>फोटो के नीचे सफेद पट्टी पर नाम व फोटो खिंचवाने की तारीख (DOP) लिखें</span>
              </label>

              {addStamp && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-600 block">
                      अभ्यर्थी का नाम (अंग्रेजी में)
                    </label>
                    <input
                      type="text"
                      value={candidateName}
                      onChange={(e) => setCandidateName(e.target.value)}
                      placeholder="उदा. RAHUL SHARMA"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-semibold text-slate-600 block">
                      फोटो की तारीख (DOP)
                    </label>
                    <input
                      type="text"
                      value={photoDate}
                      onChange={(e) => setPhotoDate(e.target.value)}
                      placeholder="DD-MM-YYYY"
                      className="w-full px-3 py-2 text-xs border border-slate-300 rounded-lg font-tabular"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <select
                value={fitMode}
                onChange={(e) => setFitMode(e.target.value as 'cover' | 'contain')}
                className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
              >
                <option value="cover">पूरा फ्रेम भरें (Auto Crop)</option>
                <option value="contain">पूरी फोटो फिट करें (सफेद बॉर्डर)</option>
              </select>

              <button
                type="button"
                disabled={processing}
                onClick={handleGenerate}
                className="px-5 py-2.5 rounded-lg bg-[#0b1f3b] hover:bg-blue-900 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-60"
              >
                <ImageIcon className="w-4 h-4" />
                <span>{processing ? 'तैयार हो रहा है...' : 'फोटो तैयार करें'}</span>
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-900">प्रीव्यू व डाउनलोड</span>
              {output && (
                <span className="font-bold text-emerald-700 font-tabular">
                  {output.width}×{output.height} px · {formatBytes(output.blob.size)}
                </span>
              )}
            </div>

            {output ? (
              <div className="space-y-3 text-center">
                <div className="p-4 bg-slate-50 border border-slate-200 rounded-lg inline-flex items-center justify-center max-w-full">
                  <img
                    src={output.previewUrl}
                    alt="तैयार एग्जाम फोटो"
                    className="max-h-72 object-contain border border-slate-300 bg-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={() =>
                    triggerDownload(
                      output.blob,
                      `${stripExtension(sourceFile.name)}_${output.width}x${output.height}.jpg`
                    )
                  }
                  className="w-full py-2.5 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs sm:text-sm font-bold inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>JPG डाउनलोड करें</span>
                </button>
              </div>
            ) : (
              <div className="h-64 bg-slate-50 border border-dashed border-slate-200 rounded-lg flex items-center justify-center text-xs text-slate-400 text-center px-4">
                विवरण सेट करके "फोटो तैयार करें" दबाएं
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

/* 9. Format Converter + Photo & Signature Template Joiner */
function ImageConverterAndJoinerWorkspace() {
  const [tab, setTab] = useState<'convert' | 'joiner'>('convert');

  // Batch Convert state
  const [files, setFiles] = useState<File[]>([]);
  const [targetFormat, setTargetFormat] = useState<'image/jpeg' | 'image/png' | 'image/webp'>('image/jpeg');
  const [converted, setConverted] = useState<
    { blob: Blob; filename: string; previewUrl: string }[]
  >([]);
  const [converting, setConverting] = useState(false);

  // Joiner state
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [signFile, setSignFile] = useState<File | null>(null);
  const [joinName, setJoinName] = useState('');
  const [joinDate, setJoinDate] = useState('');
  const [joinMaxKb, setJoinMaxKb] = useState(80);
  const [joinedResult, setJoinedResult] = useState<{
    blob: Blob;
    previewUrl: string;
    width: number;
    height: number;
  } | null>(null);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    return () => {
      converted.forEach((c) => URL.revokeObjectURL(c.previewUrl));
      if (joinedResult?.previewUrl) URL.revokeObjectURL(joinedResult.previewUrl);
    };
  }, [converted, joinedResult]);

  const handleBatchConvert = async (selectedFiles: File[]) => {
    setError('');
    converted.forEach((c) => URL.revokeObjectURL(c.previewUrl));
    setConverted([]);
    const valid = selectedFiles.filter((f) => f.type.startsWith('image/'));
    if (valid.length === 0) {
      setError('कृपया मान्य इमेज फाइलें चुनें।');
      return;
    }
    setFiles(valid);
    setConverting(true);
    try {
      const out: { blob: Blob; filename: string; previewUrl: string }[] = [];
      for (const f of valid) {
        out.push(await convertImageFormat(f, targetFormat, 0.92));
      }
      setConverted(out);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'इमेज कन्वर्ज़न विफल रहा।');
    } finally {
      setConverting(false);
    }
  };

  const handleBuildTemplate = async () => {
    if (!photoFile || !signFile) {
      setError('कृपया पासपोर्ट फोटो और हस्ताक्षर दोनों चुनें।');
      return;
    }
    setError('');
    setJoining(true);
    try {
      if (joinedResult?.previewUrl) URL.revokeObjectURL(joinedResult.previewUrl);
      const out = await createPhotoSignatureTemplate(photoFile, signFile, {
        candidateName: joinName,
        photoDate: joinDate,
        targetMaxKb: joinMaxKb,
      });
      setJoinedResult(out);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'टेम्पलेट बनाने में त्रुटि हुई।');
    } finally {
      setJoining(false);
    }
  };

  const batchInputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        <button
          type="button"
          onClick={() => setTab('convert')}
          className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
            tab === 'convert'
              ? 'bg-[#0b1f3b] text-white'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          JPG / PNG / WebP कन्वर्टर
        </button>
        <button
          type="button"
          onClick={() => setTab('joiner')}
          className={`px-4 py-2 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
            tab === 'joiner'
              ? 'bg-[#0b1f3b] text-white'
              : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
          }`}
        >
          फोटो + हस्ताक्षर एक साथ जोड़ें (MPESB टेम्पलेट)
        </button>
      </div>

      {tab === 'convert' ? (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-4 bg-slate-50 border border-slate-200 rounded-xl p-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-slate-700 block">लक्ष्य फॉर्मेट चुनें</label>
              <select
                value={targetFormat}
                onChange={(e) =>
                  setTargetFormat(e.target.value as 'image/jpeg' | 'image/png' | 'image/webp')
                }
                className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg font-semibold"
              >
                <option value="image/jpeg">JPG में बदलें</option>
                <option value="image/png">PNG में बदलें</option>
                <option value="image/webp">WebP में बदलें</option>
              </select>
            </div>

            <div className="pt-4">
              <input
                ref={batchInputRef}
                type="file"
                multiple
                accept="image/*"
                onChange={(e) => {
                  const list = e.target.files ? Array.from(e.target.files) : [];
                  if (list.length > 0) void handleBatchConvert(list);
                  if (batchInputRef.current) batchInputRef.current.value = '';
                }}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => batchInputRef.current?.click()}
                className="px-4 py-2.5 rounded-lg bg-[#0b1f3b] hover:bg-blue-900 text-white text-xs font-bold inline-flex items-center gap-2 cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                <span>{converting ? 'बदल रहे हैं...' : 'फोटो चुनें व तुरंत बदलें'}</span>
              </button>
            </div>

            {files.length > 0 && (
              <span className="text-xs text-slate-500 font-tabular pt-4">
                {files.length} फाइलें चुनी गईं
              </span>
            )}
          </div>

          {converted.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <p className="text-sm font-bold text-slate-900 font-tabular">
                  कन्वर्ट की गई फाइलें ({converted.length})
                </p>
                {converted.length > 1 && (
                  <button
                    type="button"
                    onClick={async () => {
                      const zip = await createZipFromItems(
                        converted.map((c) => ({ filename: c.filename, blob: c.blob }))
                      );
                      triggerDownload(zip, 'converted_images.zip');
                    }}
                    className="px-3.5 py-2 rounded-lg bg-emerald-700 text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <FileArchive className="w-4 h-4" />
                    <span>सभी ZIP डाउनलोड करें</span>
                  </button>
                )}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {converted.map((item) => (
                  <div
                    key={item.filename}
                    className="bg-white border border-slate-200 rounded-xl p-3 flex items-center gap-3"
                  >
                    <img
                      src={item.previewUrl}
                      alt={item.filename}
                      className="w-14 h-14 object-cover rounded-lg border border-slate-200 bg-slate-50 shrink-0"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="text-xs font-bold text-slate-900 truncate">{item.filename}</p>
                      <p className="text-[11px] text-slate-500 font-tabular">
                        {formatBytes(item.blob.size)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => triggerDownload(item.blob, item.filename)}
                      className="px-3 py-1.5 rounded-lg bg-[#0b1f3b] text-white text-xs font-semibold cursor-pointer shrink-0"
                    >
                      सेव
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-7 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <SingleImageDropzone
                label={photoFile ? `फोटो: ${photoFile.name}` : '1. पासपोर्ट फोटो चुनें'}
                hint="ऊपर बॉक्स में लगेगी"
                onSelect={(f) => setPhotoFile(f)}
              />
              <SingleImageDropzone
                label={signFile ? `साइन: ${signFile.name}` : '2. हस्ताक्षर (Signature) चुनें'}
                hint="नीचे बॉक्स में लगेंगे"
                onSelect={(f) => setSignFile(f)}
              />
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  नाम (वैकल्पिक)
                </label>
                <input
                  type="text"
                  value={joinName}
                  onChange={(e) => setJoinName(e.target.value)}
                  placeholder="RAHUL SHARMA"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  तारीख (वैकल्पिक)
                </label>
                <input
                  type="text"
                  value={joinDate}
                  onChange={(e) => setJoinDate(e.target.value)}
                  placeholder="DD-MM-YYYY"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg font-tabular"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-700 block mb-1">
                  अधिकतम KB
                </label>
                <input
                  type="number"
                  min={20}
                  max={500}
                  value={joinMaxKb}
                  onChange={(e) => setJoinMaxKb(Number(e.target.value))}
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-lg font-tabular"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={joining || !photoFile || !signFile}
              onClick={handleBuildTemplate}
              className="px-5 py-2.5 rounded-lg bg-[#0b1f3b] hover:bg-blue-900 text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <ImageIcon className="w-4 h-4" />
              <span>{joining ? 'जोड़ रहे हैं...' : 'फोटो + हस्ताक्षर टेम्पलेट बनाएं'}</span>
            </button>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 space-y-3 text-center">
            <div className="flex items-center justify-between text-xs">
              <span className="font-bold text-slate-900">संयुक्त टेम्पलेट प्रीव्यू</span>
              {joinedResult && (
                <span className="font-bold text-emerald-700 font-tabular">
                  {joinedResult.width}×{joinedResult.height} px · {formatBytes(joinedResult.blob.size)}
                </span>
              )}
            </div>
            {joinedResult ? (
              <>
                <img
                  src={joinedResult.previewUrl}
                  alt="संयुक्त फोटो और हस्ताक्षर"
                  className="max-h-72 mx-auto border border-slate-300 rounded"
                />
                <button
                  type="button"
                  onClick={() => triggerDownload(joinedResult.blob, 'photo-signature-template.jpg')}
                  className="w-full py-2.5 px-4 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  <span>टेम्पलेट JPG डाउनलोड करें</span>
                </button>
              </>
            ) : (
              <div className="h-64 bg-slate-50 border border-dashed border-slate-200 rounded-lg flex items-center justify-center text-xs text-slate-400 px-4">
                फोटो और हस्ताक्षर अपलोड करके टेम्पलेट बनाएं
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

export function ImageExamToolsWorkspace({ toolId }: { toolId: ToolId }) {
  switch (toolId) {
    case 'image-compress':
      return <ImageCompressWorkspace />;
    case 'photo-resizer':
      return <PhotoResizerWorkspace />;
    case 'image-converter':
      return <ImageConverterAndJoinerWorkspace />;
    default:
      return null;
  }
}
