import React, { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Check,
  Copy,
  FileDown,
  Loader2,
  AlertCircle,
  Share2,
  Info,
} from 'lucide-react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { settingsAPI } from '../services/api';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

const RESUME_META = {
  frontend: {
    label: 'Frontend Resume',
    defaultFileName: 'Lokesh_Kumar_Rathore_Frontend_Resume.pdf',
  },
  fullstack: {
    label: 'Full Stack Resume',
    defaultFileName: 'Lokesh_Kumar_Rathore_FullStack_Resume.pdf',
  },
};

const isInAppWebView = () => {
  if (typeof navigator === 'undefined') return false;
  const uaMatches =
    /Instagram|FBAN|FBAV|FB_IAB|WhatsApp|LinkedIn|Line|Snapchat|Twitter|MicroMessenger|\bwv\b/i.test(
      navigator.userAgent
    );
  const referrerMatches =
    typeof document !== 'undefined' &&
    /linkedin\.com|lnkd\.in|instagram\.com|facebook\.com|l\.facebook\.com|lm\.facebook\.com|t\.co/i.test(
      document.referrer || ''
    );
  return uaMatches || referrerMatches;
};

export const ResumeViewer = () => {
  const { type } = useParams();
  const meta = RESUME_META[type];
  const containerRef = useRef(null);
  const pdfBlobRef = useRef(null);

  const [status, setStatus] = useState('loading'); // 'loading' | 'ready' | 'error'
  const [errorMsg, setErrorMsg] = useState('');
  const [fileName, setFileName] = useState(meta?.defaultFileName || 'Resume.pdf');
  const [pageCount, setPageCount] = useState(0);
  const [copied, setCopied] = useState(false);
  const [inAppNotice, setInAppNotice] = useState(false);

  const inApp = isInAppWebView();
  const downloadUrl = meta ? settingsAPI.getResumeDownloadUrl(type) : '';
  const absoluteDownloadUrl =
    typeof window !== 'undefined' && downloadUrl
      ? new URL(downloadUrl, window.location.origin).href
      : downloadUrl;

  useEffect(() => {
    if (!meta) return;

    let cancelled = false;

    const loadAndRenderPdf = async () => {
      try {
        setErrorMsg('');
        pdfBlobRef.current = null;

        const settingsRes = await settingsAPI.get().catch(() => null);
        const savedName = settingsRes?.data?.resumes?.[type]?.originalName;
        if (!cancelled && savedName) {
          setFileName(savedName);
        }

        const response = await fetch(downloadUrl);
        if (!response.ok) {
          throw new Error('Unable to load resume PDF from server.');
        }

        const buffer = await response.arrayBuffer();
        if (!cancelled) {
          pdfBlobRef.current = new Blob([buffer], { type: 'application/pdf' });
        }

        const pdfDoc = await pdfjsLib.getDocument({ data: buffer }).promise;
        if (cancelled) return;

        setPageCount(pdfDoc.numPages);
        const container = containerRef.current;
        if (!container) return;
        container.innerHTML = '';

        const maxCssWidth = Math.min(window.innerWidth - 24, 860);
        const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

        for (let pageNum = 1; pageNum <= pdfDoc.numPages; pageNum += 1) {
          const page = await pdfDoc.getPage(pageNum);
          if (cancelled) return;

          const unscaledViewport = page.getViewport({ scale: 1 });
          const cssScale = maxCssWidth / unscaledViewport.width;
          const viewport = page.getViewport({ scale: cssScale * pixelRatio });

          const canvas = document.createElement('canvas');
          canvas.width = Math.floor(viewport.width);
          canvas.height = Math.floor(viewport.height);
          canvas.style.width = `${Math.floor(unscaledViewport.width * cssScale)}px`;
          canvas.style.height = `${Math.floor(unscaledViewport.height * cssScale)}px`;
          canvas.className = 'rounded-xl shadow-2xl bg-white mx-auto block';

          const ctx = canvas.getContext('2d');
          await page.render({ canvasContext: ctx, viewport }).promise;
          if (cancelled) return;

          container.appendChild(canvas);
        }

        setStatus('ready');
      } catch (err) {
        if (!cancelled) {
          setStatus('error');
          setErrorMsg(err.message || 'Failed to render resume preview.');
        }
      }
    };

    loadAndRenderPdf();
    return () => {
      cancelled = true;
    };
  }, [type, meta, downloadUrl]);

  const copyDownloadLink = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(absoluteDownloadUrl);
        setCopied(true);
        setTimeout(() => setCopied(false), 3000);
      }
    } catch {
      // Ignore clipboard errors in restricted WebViews
    }
  };

  const handleShareOrSave = async () => {
    try {
      if (pdfBlobRef.current && typeof File !== 'undefined' && navigator.share) {
        const file = new File([pdfBlobRef.current], fileName, { type: 'application/pdf' });
        if (navigator.canShare?.({ files: [file] })) {
          await navigator.share({ files: [file], title: meta?.label || 'Resume' });
          return true;
        }
      }
      if (navigator.share) {
        await navigator.share({ title: meta?.label || 'Resume', url: absoluteDownloadUrl });
        return true;
      }
    } catch {
      return false;
    }
    return false;
  };

  const handleDownloadClick = async (e) => {
    if (!inApp) return;

    e.preventDefault();
    const shared = await handleShareOrSave();
    if (!shared) {
      await copyDownloadLink();
      setInAppNotice(true);
    }
  };

  return (
    <div className="min-h-screen bg-dark-950 text-slate-100 flex flex-col">
      <header className="glass-nav border-b border-white/10 sticky top-0 z-30 px-3 sm:px-6 py-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <Link
            to="/"
            className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-xs font-mono text-slate-200 flex items-center gap-1.5 border border-white/10"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back</span>
          </Link>
          <div>
            <h1 className="text-sm sm:text-base font-display font-bold text-white leading-tight">
              {meta?.label || 'Resume'}
            </h1>
            {pageCount > 0 && (
              <p className="text-[11px] font-mono text-slate-400">
                {fileName} • {pageCount} {pageCount === 1 ? 'page' : 'pages'}
              </p>
            )}
          </div>
        </div>

        {meta && (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={copyDownloadLink}
              className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 text-xs font-medium flex items-center gap-1.5 border border-white/10 cursor-pointer"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-accent-sky" />
                  <span>Copy Link</span>
                </>
              )}
            </button>

            {typeof navigator !== 'undefined' && typeof navigator.share === 'function' && (
              <button
                type="button"
                onClick={handleShareOrSave}
                className="px-3 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 text-slate-200 text-xs font-medium flex items-center gap-1.5 border border-white/10 cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5 text-accent-sky" />
                <span>Save / Share</span>
              </button>
            )}

            <a
              href={downloadUrl}
              download={fileName}
              onClick={handleDownloadClick}
              className="px-3.5 py-1.5 rounded-lg bg-gradient-to-r from-accent-blue to-accent-violet text-white text-xs font-semibold flex items-center gap-1.5 shadow-glow-blue"
            >
              <FileDown className="w-3.5 h-3.5" />
              <span>Download</span>
            </a>
          </div>
        )}
      </header>

      {inApp && (inAppNotice || status === 'ready') && (
        <div
          className={`border-b px-4 py-2.5 text-xs flex items-center justify-center gap-2 text-center transition-colors ${
            inAppNotice
              ? 'bg-amber-500/15 border-amber-500/30 text-amber-200 font-medium'
              : 'bg-sky-500/10 border-sky-500/20 text-sky-200'
          }`}
        >
          <Info className={`w-4 h-4 flex-shrink-0 ${inAppNotice ? 'text-amber-300' : 'text-accent-sky'}`} />
          <span>
            {inAppNotice
              ? 'Link copied! LinkedIn blocks direct downloads — tap top-right ⋮ → "Open in Browser" (Chrome/Safari) to download.'
              : 'Viewing inside app browser — tap ⋮ (top right) → "Open in Browser" to download PDF.'}
          </span>
        </div>
      )}

      <main className="flex-1 px-3 py-6 flex flex-col items-center">
        {!meta ? (
          <div className="max-w-md w-full glass-card p-6 rounded-2xl border border-rose-500/30 text-center space-y-4 my-10">
            <AlertCircle className="w-10 h-10 text-rose-400 mx-auto" />
            <p className="text-sm text-slate-200">Invalid resume type requested.</p>
          </div>
        ) : (
          <>
            {status === 'loading' && (
              <div className="py-20 flex flex-col items-center gap-3 text-slate-300">
                <Loader2 className="w-8 h-8 animate-spin text-accent-sky" />
                <p className="text-sm font-mono">Loading {meta.label}...</p>
              </div>
            )}

            {status === 'error' && (
              <div className="max-w-md w-full glass-card p-6 rounded-2xl border border-rose-500/30 text-center space-y-4 my-10">
                <AlertCircle className="w-10 h-10 text-rose-400 mx-auto" />
                <p className="text-sm text-slate-200">{errorMsg}</p>
                <button
                  type="button"
                  onClick={copyDownloadLink}
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-accent-blue text-white text-xs font-semibold cursor-pointer"
                >
                  <Copy className="w-4 h-4" />
                  <span>Copy Download Link</span>
                </button>
              </div>
            )}

            <div
              ref={containerRef}
              className={`w-full max-w-4xl space-y-4 ${status === 'ready' ? 'block' : 'hidden'}`}
            />
          </>
        )}
      </main>
    </div>
  );
};

export default ResumeViewer;
