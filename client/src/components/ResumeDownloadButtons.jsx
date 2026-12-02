import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { FileDown, Loader2 } from 'lucide-react';
import { personalInfo } from '../data/portfolioData';
import { settingsAPI } from '../services/api';

const RESUME_OPTIONS = [
  {
    key: 'frontend',
    label: 'Frontend Resume',
    defaultFileName: 'Lokesh_Kumar_Rathore_Frontend_Resume.pdf',
    iconClass: 'text-accent-sky',
    heroClass:
      'bg-gradient-to-r from-sky-500/20 via-blue-500/15 to-cyan-500/20 hover:from-sky-500/30 hover:to-cyan-500/30 text-white border border-accent-sky/50 hover:border-accent-sky shadow-glow-cyan',
    aboutClass:
      'bg-gradient-to-r from-accent-blue to-accent-cyan text-white border border-accent-sky/40 shadow-glow-cyan hover:opacity-95',
  },
  {
    key: 'fullstack',
    label: 'Full Stack Resume',
    defaultFileName: 'Lokesh_Kumar_Rathore_FullStack_Resume.pdf',
    iconClass: 'text-accent-purple',
    heroClass:
      'bg-gradient-to-r from-violet-500/20 via-purple-500/15 to-indigo-500/20 hover:from-violet-500/30 hover:to-indigo-500/30 text-white border border-accent-violet/50 hover:border-accent-purple shadow-glow-violet',
    aboutClass:
      'bg-gradient-to-r from-accent-violet to-accent-purple text-white border border-accent-violet/40 shadow-glow-violet hover:opacity-95',
  },
];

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

const isMobileDevice = () => {
  if (typeof navigator === 'undefined') return false;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);
};

/**
 * Renders either the uploaded Frontend / Full Stack resume download buttons
 * or falls back to the static default resume button when none are uploaded.
 */
export const ResumeDownloadButtons = ({ resumes, variant = 'hero' }) => {
  const [downloadingKey, setDownloadingKey] = useState(null);
  const isHero = variant === 'hero';
  const inApp = isInAppWebView();
  const mobile = isMobileDevice();
  const availableOptions = RESUME_OPTIONS.filter((opt) => Boolean(resumes?.[opt.key]?.url));

  const baseClass = isHero
    ? 'px-5 py-3 rounded-xl font-medium text-sm flex items-center justify-center gap-2 transition-all duration-300 hover:scale-[1.02] active:scale-[0.98] w-full sm:w-auto shadow-sm cursor-pointer'
    : 'px-5 py-2.5 rounded-xl text-xs sm:text-sm font-medium flex items-center gap-2 transition-all cursor-pointer';

  const handleDesktopDownload = async (opt) => {
    if (downloadingKey) return;

    const downloadUrl = settingsAPI.getResumeDownloadUrl(opt.key);
    const previewUrl = settingsAPI.getResumePreviewUrl(opt.key);
    const fileName = resumes?.[opt.key]?.originalName || opt.defaultFileName;

    try {
      setDownloadingKey(opt.key);
      const response = await fetch(downloadUrl);
      if (!response.ok) {
        throw new Error('Failed to fetch resume');
      }

      const blob = new Blob([await response.blob()], { type: 'application/pdf' });
      const blobUrl = URL.createObjectURL(blob);

      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = fileName;
      link.rel = 'noopener noreferrer';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      setTimeout(() => URL.revokeObjectURL(blobUrl), 10000);
    } catch {
      const opened = window.open(previewUrl, '_blank', 'noopener,noreferrer');
      if (!opened) {
        window.location.assign(previewUrl);
      }
    } finally {
      setDownloadingKey(null);
    }
  };

  if (availableOptions.length > 0) {
    return (
      <>
        {availableOptions.map((opt) => {
          const fileName = resumes?.[opt.key]?.originalName || opt.defaultFileName;

          if (inApp) {
            return (
              <Link
                key={opt.key}
                to={`/resume/${opt.key}`}
                id={`${variant}-btn-resume-${opt.key}`}
                className={`${baseClass} ${isHero ? opt.heroClass : opt.aboutClass}`}
              >
                <FileDown className={`w-4 h-4 ${isHero ? opt.iconClass : 'text-white'}`} />
                <span className="font-semibold tracking-wide">{opt.label}</span>
              </Link>
            );
          }

          if (mobile) {
            return (
              <a
                key={opt.key}
                href={settingsAPI.getResumeDownloadUrl(opt.key)}
                download={fileName}
                id={`${variant}-btn-resume-${opt.key}`}
                className={`${baseClass} ${isHero ? opt.heroClass : opt.aboutClass}`}
              >
                <FileDown className={`w-4 h-4 ${isHero ? opt.iconClass : 'text-white'}`} />
                <span className="font-semibold tracking-wide">{opt.label}</span>
              </a>
            );
          }

          const isBusy = downloadingKey === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              onClick={() => handleDesktopDownload(opt)}
              disabled={Boolean(downloadingKey)}
              id={`${variant}-btn-resume-${opt.key}`}
              className={`${baseClass} ${isHero ? opt.heroClass : opt.aboutClass} ${isBusy ? 'opacity-80' : ''}`}
            >
              {isBusy ? (
                <Loader2 className={`w-4 h-4 animate-spin ${isHero ? opt.iconClass : 'text-white'}`} />
              ) : (
                <FileDown className={`w-4 h-4 ${isHero ? opt.iconClass : 'text-white'}`} />
              )}
              <span className="font-semibold tracking-wide">
                {isBusy ? 'Downloading...' : opt.label}
              </span>
            </button>
          );
        })}
      </>
    );
  }

  return (
    <a
      href={personalInfo.resumePath}
      download={personalInfo.resumeDownloadName}
      id={isHero ? 'hero-btn-resume' : 'about-download-resume'}
      className={`${baseClass} ${
        isHero
          ? 'glass-card hover:bg-white/10 text-white border border-white/10 hover:border-accent-sky/40'
          : 'bg-gradient-to-r from-accent-blue to-accent-violet text-white shadow-glow-blue hover:opacity-95'
      }`}
    >
      <FileDown className={`w-4 h-4 ${isHero ? 'text-accent-sky' : ''}`} />
      <span>{isHero ? 'Download Resume' : 'Download Resume (PDF)'}</span>
    </a>
  );
};

export default ResumeDownloadButtons;
