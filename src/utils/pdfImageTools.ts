import JSZip from 'jszip';
import { PDFDocument, degrees } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(kb >= 100 ? 0 : 1)} KB`;
  const mb = kb / 1024;
  return `${mb.toFixed(2)} MB`;
}

export function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function toPdfBlob(bytes: Uint8Array): Blob {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Blob([copy.buffer], { type: 'application/pdf' });
}

export function stripExtension(filename: string): string {
  return filename.replace(/\.[^/.]+$/, '') || 'document';
}

export function parsePageRange(input: string, totalPages: number): number[] {
  const trimmed = input.trim();
  if (!trimmed) {
    return Array.from({ length: totalPages }, (_, idx) => idx + 1);
  }
  const selected = new Set<number>();
  const parts = trimmed.split(',');
  for (const rawPart of parts) {
    const part = rawPart.trim();
    if (!part) continue;
    const rangeMatch = part.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const start = Math.max(1, Number(rangeMatch[1]));
      const end = Math.min(totalPages, Number(rangeMatch[2]));
      const lo = Math.min(start, end);
      const hi = Math.max(start, end);
      for (let p = lo; p <= hi; p += 1) {
        if (p >= 1 && p <= totalPages) selected.add(p);
      }
      continue;
    }
    const single = Number(part);
    if (Number.isInteger(single) && single >= 1 && single <= totalPages) {
      selected.add(single);
    }
  }
  return Array.from(selected).sort((a, b) => a - b);
}

function loadImageFromFile(file: File): Promise<{ img: HTMLImageElement; revoke: () => void }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => resolve({ img, revoke: () => URL.revokeObjectURL(url) });
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`"${file.name}" इमेज लोड नहीं हो सकी।`));
    };
    img.src = url;
  });
}

async function fileToNormalizedJpegOrPngBytes(
  file: File,
  qualityMode: 'original' | 'high' | 'compact'
): Promise<{ bytes: Uint8Array; kind: 'jpg' | 'png'; width: number; height: number }> {
  const { img, revoke } = await loadImageFromFile(file);
  try {
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;

    if (qualityMode === 'original') {
      const rawBuf = new Uint8Array(await file.arrayBuffer());
      if (file.type === 'image/jpeg' || /\.jpe?g$/i.test(file.name)) {
        return { bytes: rawBuf, kind: 'jpg', width, height };
      }
      if (file.type === 'image/png' || /\.png$/i.test(file.name)) {
        return { bytes: rawBuf, kind: 'png', width, height };
      }
    }

    const canvas = document.createElement('canvas');
    const maxDim = qualityMode === 'compact' ? 1600 : 2800;
    const scale = Math.min(1, maxDim / Math.max(width, height));
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));
    canvas.width = targetW;
    canvas.height = targetH;

    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context उपलब्ध नहीं है।');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, targetW, targetH);
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const jpegQuality = qualityMode === 'compact' ? 0.72 : 0.9;
    const blob = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (b) => (b ? resolve(b) : reject(new Error('इमेज एन्कोडिंग विफल रही।'))),
        'image/jpeg',
        jpegQuality
      );
    });
    return {
      bytes: new Uint8Array(await blob.arrayBuffer()),
      kind: 'jpg',
      width: targetW,
      height: targetH,
    };
  } finally {
    revoke();
  }
}

export type PdfPageSizePreset = 'a4' | 'letter' | 'fit';
export type PdfOrientation = 'auto' | 'portrait' | 'landscape';
export type PdfMarginPreset = 'none' | 'small' | 'normal';

export async function imagesToPdf(
  files: File[],
  options: {
    pageSize: PdfPageSizePreset;
    orientation: PdfOrientation;
    margin: PdfMarginPreset;
    quality: 'original' | 'high' | 'compact';
    onProgress?: (done: number, total: number) => void;
  }
): Promise<Blob> {
  if (files.length === 0) throw new Error('कृपया कम से कम एक फोटो चुनें।');

  const doc = await PDFDocument.create();
  const marginMap: Record<PdfMarginPreset, number> = {
    none: 0,
    small: 24,
    normal: 48,
  };
  const marginPt = options.pageSize === 'fit' ? 0 : marginMap[options.margin];

  for (let i = 0; i < files.length; i += 1) {
    const file = files[i];
    const encoded = await fileToNormalizedJpegOrPngBytes(file, options.quality);
    const embedded =
      encoded.kind === 'png'
        ? await doc.embedPng(encoded.bytes)
        : await doc.embedJpg(encoded.bytes);

    let pageW = encoded.width;
    let pageH = encoded.height;

    if (options.pageSize !== 'fit') {
      const base = options.pageSize === 'a4' ? [595.28, 841.89] : [612, 792];
      const isLandscapeImage = encoded.width > encoded.height;
      const useLandscape =
        options.orientation === 'landscape' ||
        (options.orientation === 'auto' && isLandscapeImage);
      pageW = useLandscape ? base[1] : base[0];
      pageH = useLandscape ? base[0] : base[1];
    }

    const page = doc.addPage([pageW, pageH]);
    const availW = Math.max(20, pageW - marginPt * 2);
    const availH = Math.max(20, pageH - marginPt * 2);
    const scale =
      options.pageSize === 'fit'
        ? 1
        : Math.min(availW / encoded.width, availH / encoded.height);

    const drawW = encoded.width * scale;
    const drawH = encoded.height * scale;
    const x = (pageW - drawW) / 2;
    const y = (pageH - drawH) / 2;

    page.drawImage(embedded, { x, y, width: drawW, height: drawH });
    options.onProgress?.(i + 1, files.length);
  }

  const pdfBytes = await doc.save();
  return toPdfBlob(pdfBytes);
}

export async function getPdfPageCount(file: File): Promise<number> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data: bytes });
  const pdf = await loadingTask.promise;
  try {
    return pdf.numPages;
  } finally {
    await loadingTask.destroy();
  }
}

export async function renderPdfThumbnails(
  file: File,
  maxPages = 40,
  scale = 0.45
): Promise<{ totalPages: number; previews: { pageNumber: number; dataUrl: string }[] }> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data: bytes });
  const pdf = await loadingTask.promise;
  try {
    const totalPages = pdf.numPages;
    const limit = Math.min(totalPages, maxPages);
    const previews: { pageNumber: number; dataUrl: string }[] = [];

    for (let pageNum = 1; pageNum <= limit; pageNum += 1) {
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        await page.render({ canvasContext: ctx, viewport, canvas }).promise;
        previews.push({
          pageNumber: pageNum,
          dataUrl: canvas.toDataURL('image/jpeg', 0.78),
        });
      }
      page.cleanup();
    }
    return { totalPages, previews };
  } finally {
    await loadingTask.destroy();
  }
}

export async function pdfToImages(
  file: File,
  options: {
    pages: number[];
    format: 'jpeg' | 'png';
    scale: number;
    quality: number;
    onProgress?: (done: number, total: number) => void;
  }
): Promise<{ pageNumber: number; blob: Blob; previewUrl: string; filename: string }[]> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data: bytes });
  const pdf = await loadingTask.promise;
  try {
    const validPages = options.pages.filter((p) => p >= 1 && p <= pdf.numPages);
    if (validPages.length === 0) throw new Error('कोई मान्य पेज संख्या नहीं मिली।');
    const baseName = stripExtension(file.name);
    const ext = options.format === 'png' ? 'png' : 'jpg';
    const mime = options.format === 'png' ? 'image/png' : 'image/jpeg';
    const results: { pageNumber: number; blob: Blob; previewUrl: string; filename: string }[] = [];

    for (let i = 0; i < validPages.length; i += 1) {
      const pageNum = validPages[i];
      const page = await pdf.getPage(pageNum);
      const viewport = page.getViewport({ scale: options.scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas context उपलब्ध नहीं है।');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport, canvas }).promise;

      const blob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error(`पेज ${pageNum} कन्वर्ट नहीं हो सका।`))),
          mime,
          options.quality
        );
      });
      results.push({
        pageNumber: pageNum,
        blob,
        previewUrl: URL.createObjectURL(blob),
        filename: `${baseName}_page_${pageNum}.${ext}`,
      });
      page.cleanup();
      options.onProgress?.(i + 1, validPages.length);
    }
    return results;
  } finally {
    await loadingTask.destroy();
  }
}

export async function createZipFromItems(
  items: { filename: string; blob: Blob }[]
): Promise<Blob> {
  const zip = new JSZip();
  for (const item of items) {
    zip.file(item.filename, item.blob);
  }
  return zip.generateAsync({ type: 'blob' });
}

export async function mergePdfs(
  files: File[],
  onProgress?: (done: number, total: number) => void
): Promise<Blob> {
  if (files.length < 2) throw new Error('मर्ज करने के लिए कम से कम 2 PDF फाइलें चुनें।');
  const merged = await PDFDocument.create();
  for (let i = 0; i < files.length; i += 1) {
    const bytes = await files[i].arrayBuffer();
    const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
    const copied = await merged.copyPages(src, src.getPageIndices());
    for (const page of copied) {
      merged.addPage(page);
    }
    onProgress?.(i + 1, files.length);
  }
  const outBytes = await merged.save();
  return toPdfBlob(outBytes);
}

export async function splitPdf(
  file: File,
  mode: 'extract' | 'each',
  selectedPages: number[]
): Promise<{ singleBlob?: Blob; zipItems?: { filename: string; blob: Blob }[] }> {
  const bytes = await file.arrayBuffer();
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const total = src.getPageCount();
  const validPages = selectedPages.filter((p) => p >= 1 && p <= total);
  if (validPages.length === 0) throw new Error('कृपया कम से कम 1 मान्य पेज चुनें।');

  const baseName = stripExtension(file.name);

  if (mode === 'extract') {
    const outDoc = await PDFDocument.create();
    const copied = await outDoc.copyPages(
      src,
      validPages.map((p) => p - 1)
    );
    copied.forEach((p) => outDoc.addPage(p));
    const outBytes = await outDoc.save();
    return { singleBlob: toPdfBlob(outBytes) };
  }

  const zipItems: { filename: string; blob: Blob }[] = [];
  for (const pageNum of validPages) {
    const singleDoc = await PDFDocument.create();
    const [copied] = await singleDoc.copyPages(src, [pageNum - 1]);
    singleDoc.addPage(copied);
    const outBytes = await singleDoc.save();
    zipItems.push({
      filename: `${baseName}_page_${pageNum}.pdf`,
      blob: toPdfBlob(outBytes),
    });
  }
  return { zipItems };
}

export async function compressPdf(
  file: File,
  options: {
    mode: 'strong' | 'balanced' | 'high' | 'custom';
    customScale?: number;
    customQuality?: number;
    onProgress?: (done: number, total: number) => void;
  }
): Promise<Blob> {
  const preset =
    options.mode === 'strong'
      ? { scale: 1.05, quality: 0.48 }
      : options.mode === 'balanced'
      ? { scale: 1.35, quality: 0.65 }
      : options.mode === 'high'
      ? { scale: 1.75, quality: 0.8 }
      : {
          scale: options.customScale ?? 1.3,
          quality: options.customQuality ?? 0.65,
        };

  const srcBytes = new Uint8Array(await file.arrayBuffer());
  const loadingTask = pdfjsLib.getDocument({ data: srcBytes });
  const pdf = await loadingTask.promise;
  try {
    const outDoc = await PDFDocument.create();
    const total = pdf.numPages;

    for (let pageNum = 1; pageNum <= total; pageNum += 1) {
      const page = await pdf.getPage(pageNum);
      const origViewport = page.getViewport({ scale: 1 });
      const renderViewport = page.getViewport({ scale: preset.scale });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(renderViewport.width));
      canvas.height = Math.max(1, Math.floor(renderViewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas context उपलब्ध नहीं है।');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: ctx, viewport: renderViewport, canvas }).promise;

      const jpgBlob = await new Promise<Blob>((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error('पेज कम्प्रेशन विफल रहा।'))),
          'image/jpeg',
          preset.quality
        );
      });
      const jpgBytes = new Uint8Array(await jpgBlob.arrayBuffer());
      const embedded = await outDoc.embedJpg(jpgBytes);
      const outPage = outDoc.addPage([origViewport.width, origViewport.height]);
      outPage.drawImage(embedded, {
        x: 0,
        y: 0,
        width: origViewport.width,
        height: origViewport.height,
      });
      page.cleanup();
      options.onProgress?.(pageNum, total);
    }

    const savedBytes = await outDoc.save({ useObjectStreams: true });
    return toPdfBlob(savedBytes);
  } finally {
    await loadingTask.destroy();
  }
}

export async function organizePdfPages(
  file: File,
  pageConfigs: { pageNumber: number; rotationDeg: number; deleted: boolean }[]
): Promise<Blob> {
  const kept = pageConfigs.filter((c) => !c.deleted);
  if (kept.length === 0) throw new Error('कम से कम 1 पेज शेष रहना आवश्यक है।');

  const bytes = await file.arrayBuffer();
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const outDoc = await PDFDocument.create();
  const copied = await outDoc.copyPages(
    src,
    kept.map((c) => c.pageNumber - 1)
  );
  copied.forEach((page, idx) => {
    const existingAngle = page.getRotation().angle;
    const addAngle = kept[idx].rotationDeg % 360;
    if (addAngle !== 0) {
      page.setRotation(degrees((existingAngle + addAngle) % 360));
    }
    outDoc.addPage(page);
  });

  const saved = await outDoc.save();
  return toPdfBlob(saved);
}

function canvasToBlob(canvas: HTMLCanvasElement, mime: string, quality?: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error('फोटो प्रोसेसिंग विफल रही।'))),
      mime,
      quality
    );
  });
}

export async function compressImageToTargetKb(
  file: File,
  options: {
    mode: 'target-kb' | 'manual';
    targetKb: number;
    manualQuality: number;
    maxDimension: number;
    format: 'image/jpeg' | 'image/webp';
  }
): Promise<{ blob: Blob; width: number; height: number; previewUrl: string }> {
  const { img, revoke } = await loadImageFromFile(file);
  try {
    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;

    const renderAtScale = async (scale: number, quality: number) => {
      const w = Math.max(32, Math.round(srcW * scale));
      const h = Math.max(32, Math.round(srcH * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Canvas context उपलब्ध नहीं है।');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
      ctx.drawImage(img, 0, 0, w, h);
      const blob = await canvasToBlob(canvas, options.format, quality);
      return { blob, width: w, height: h };
    };

    const baseScale =
      options.maxDimension > 0 ? Math.min(1, options.maxDimension / Math.max(srcW, srcH)) : 1;

    if (options.mode === 'manual') {
      const res = await renderAtScale(baseScale, options.manualQuality);
      return { ...res, previewUrl: URL.createObjectURL(res.blob) };
    }

    const targetBytes = Math.max(4, options.targetKb) * 1024;
    let currentScale = baseScale;
    let bestResult: { blob: Blob; width: number; height: number } | null = null;

    for (let scaleAttempt = 0; scaleAttempt < 4; scaleAttempt += 1) {
      let lo = 0.08;
      let hi = 0.96;
      let candidateAtScale: { blob: Blob; width: number; height: number } | null = null;

      for (let iter = 0; iter < 8; iter += 1) {
        const mid = (lo + hi) / 2;
        const res = await renderAtScale(currentScale, mid);
        if (res.blob.size <= targetBytes) {
          candidateAtScale = res;
          lo = mid;
        } else {
          hi = mid;
        }
      }

      if (candidateAtScale) {
        bestResult = candidateAtScale;
        break;
      }

      const lowestAtScale = await renderAtScale(currentScale, 0.08);
      bestResult = lowestAtScale;
      if (lowestAtScale.blob.size <= targetBytes) break;
      currentScale *= 0.72;
    }

    const finalRes = bestResult || (await renderAtScale(baseScale, 0.75));
    return { ...finalRes, previewUrl: URL.createObjectURL(finalRes.blob) };
  } finally {
    revoke();
  }
}

export async function resizePhotoWithStamp(
  file: File,
  options: {
    width: number;
    height: number;
    fitMode: 'cover' | 'contain';
    addStamp: boolean;
    candidateName: string;
    photoDate: string;
    targetMaxKb: number;
  }
): Promise<{ blob: Blob; previewUrl: string; width: number; height: number }> {
  const { img, revoke } = await loadImageFromFile(file);
  try {
    const outW = Math.max(40, Math.round(options.width));
    const outH = Math.max(40, Math.round(options.height));
    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context उपलब्ध नहीं है।');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, outW, outH);

    const hasStampText =
      options.addStamp && (options.candidateName.trim().length > 0 || options.photoDate.trim().length > 0);
    const stripHeight = hasStampText ? Math.max(26, Math.round(outH * 0.2)) : 0;
    const photoAreaH = Math.max(20, outH - stripHeight);

    const srcW = img.naturalWidth || img.width;
    const srcH = img.naturalHeight || img.height;
    const scale =
      options.fitMode === 'cover'
        ? Math.max(outW / srcW, photoAreaH / srcH)
        : Math.min(outW / srcW, photoAreaH / srcH);
    const drawW = srcW * scale;
    const drawH = srcH * scale;
    const dx = (outW - drawW) / 2;
    const dy = (photoAreaH - drawH) / 2;

    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, outW, photoAreaH);
    ctx.clip();
    ctx.drawImage(img, dx, dy, drawW, drawH);
    ctx.restore();

    if (hasStampText) {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, photoAreaH, outW, stripHeight);
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, photoAreaH);
      ctx.lineTo(outW, photoAreaH);
      ctx.stroke();

      const lines: string[] = [];
      if (options.candidateName.trim()) {
        lines.push(options.candidateName.trim().toUpperCase());
      }
      if (options.photoDate.trim()) {
        lines.push(`DOP: ${options.photoDate.trim()}`);
      }

      const fontSize = Math.max(
        9,
        Math.min(18, Math.floor(stripHeight / (lines.length === 2 ? 2.5 : 1.7)))
      );
      ctx.fillStyle = '#0F172A';
      ctx.font = `700 ${fontSize}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      if (lines.length === 2) {
        ctx.fillText(lines[0], outW / 2, photoAreaH + stripHeight * 0.34, outW - 10);
        ctx.fillText(lines[1], outW / 2, photoAreaH + stripHeight * 0.72, outW - 10);
      } else {
        ctx.fillText(lines[0], outW / 2, photoAreaH + stripHeight / 2, outW - 10);
      }
    }

    const limitBytes = options.targetMaxKb > 0 ? options.targetMaxKb * 1024 : 0;
    let bestBlob = await canvasToBlob(canvas, 'image/jpeg', 0.92);

    if (limitBytes > 0 && bestBlob.size > limitBytes) {
      let lo = 0.1;
      let hi = 0.92;
      for (let i = 0; i < 8; i += 1) {
        const mid = (lo + hi) / 2;
        const candidate = await canvasToBlob(canvas, 'image/jpeg', mid);
        if (candidate.size <= limitBytes) {
          bestBlob = candidate;
          lo = mid;
        } else {
          hi = mid;
          if (i === 7 && bestBlob.size > limitBytes) {
            bestBlob = candidate;
          }
        }
      }
    }

    return {
      blob: bestBlob,
      previewUrl: URL.createObjectURL(bestBlob),
      width: outW,
      height: outH,
    };
  } finally {
    revoke();
  }
}

export async function convertImageFormat(
  file: File,
  format: 'image/jpeg' | 'image/png' | 'image/webp',
  quality = 0.92
): Promise<{ blob: Blob; filename: string; previewUrl: string }> {
  const { img, revoke } = await loadImageFromFile(file);
  try {
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context उपलब्ध नहीं है।');

    if (format === 'image/jpeg') {
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, w, h);
    }
    ctx.drawImage(img, 0, 0, w, h);
    const blob = await canvasToBlob(canvas, format, quality);
    const ext = format === 'image/png' ? 'png' : format === 'image/webp' ? 'webp' : 'jpg';
    return {
      blob,
      filename: `${stripExtension(file.name)}.${ext}`,
      previewUrl: URL.createObjectURL(blob),
    };
  } finally {
    revoke();
  }
}

export async function createPhotoSignatureTemplate(
  photoFile: File,
  signFile: File,
  options: {
    candidateName?: string;
    photoDate?: string;
    targetMaxKb?: number;
  }
): Promise<{ blob: Blob; previewUrl: string; width: number; height: number }> {
  const loadedPhoto = await loadImageFromFile(photoFile);
  const loadedSign = await loadImageFromFile(signFile);
  try {
    const width = 420;
    const height = 600;
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas context उपलब्ध नहीं है।');

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);

    ctx.strokeStyle = '#334155';
    ctx.lineWidth = 2;
    ctx.strokeRect(12, 12, width - 24, height - 24);

    // Photo Box (top)
    const pBoxX = 55;
    const pBoxY = 30;
    const pBoxW = 310;
    const pBoxH = 360;
    const pImg = loadedPhoto.img;
    const pScale = Math.min(pBoxW / (pImg.naturalWidth || 1), pBoxH / (pImg.naturalHeight || 1));
    const pw = (pImg.naturalWidth || 1) * pScale;
    const ph = (pImg.naturalHeight || 1) * pScale;
    ctx.drawImage(pImg, pBoxX + (pBoxW - pw) / 2, pBoxY + (pBoxH - ph) / 2, pw, ph);
    ctx.strokeStyle = '#94A3B8';
    ctx.lineWidth = 1;
    ctx.strokeRect(pBoxX, pBoxY, pBoxW, pBoxH);

    // Optional Name / Date Stamp bar under photo
    if (options.candidateName?.trim() || options.photoDate?.trim()) {
      ctx.fillStyle = '#0F172A';
      ctx.font = '700 15px sans-serif';
      ctx.textAlign = 'center';
      const label = [
        options.candidateName?.trim().toUpperCase(),
        options.photoDate?.trim() ? `DATE: ${options.photoDate.trim()}` : '',
      ]
        .filter(Boolean)
        .join('  |  ');
      ctx.fillText(label, width / 2, 414, width - 56);
    }

    // Divider line
    ctx.strokeStyle = '#CBD5E1';
    ctx.beginPath();
    ctx.moveTo(32, 434);
    ctx.lineTo(width - 32, 434);
    ctx.stroke();

    // Signature Box (bottom)
    const sBoxX = 45;
    const sBoxY = 452;
    const sBoxW = 330;
    const sBoxH = 115;
    const sImg = loadedSign.img;
    const sScale = Math.min(sBoxW / (sImg.naturalWidth || 1), sBoxH / (sImg.naturalHeight || 1));
    const sw = (sImg.naturalWidth || 1) * sScale;
    const sh = (sImg.naturalHeight || 1) * sScale;
    ctx.drawImage(sImg, sBoxX + (sBoxW - sw) / 2, sBoxY + (sBoxH - sh) / 2, sw, sh);
    ctx.strokeStyle = '#94A3B8';
    ctx.strokeRect(sBoxX, sBoxY, sBoxW, sBoxH);

    const limitBytes = options.targetMaxKb && options.targetMaxKb > 0 ? options.targetMaxKb * 1024 : 0;
    let bestBlob = await canvasToBlob(canvas, 'image/jpeg', 0.9);
    if (limitBytes > 0 && bestBlob.size > limitBytes) {
      let lo = 0.1;
      let hi = 0.9;
      for (let i = 0; i < 8; i += 1) {
        const mid = (lo + hi) / 2;
        const candidate = await canvasToBlob(canvas, 'image/jpeg', mid);
        if (candidate.size <= limitBytes) {
          bestBlob = candidate;
          lo = mid;
        } else {
          hi = mid;
          if (i === 7 && bestBlob.size > limitBytes) bestBlob = candidate;
        }
      }
    }

    return {
      blob: bestBlob,
      previewUrl: URL.createObjectURL(bestBlob),
      width,
      height,
    };
  } finally {
    loadedPhoto.revoke();
    loadedSign.revoke();
  }
}
