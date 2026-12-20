import React from 'react';

export function STLogoMark({
  variant = 'navy',
  size = 36,
  className = '',
  initials = 'ST',
}: {
  variant?: 'navy' | 'white' | 'circle';
  size?: number;
  className?: string;
  initials?: string;
}) {
  const monogram = (initials || 'ST').trim().slice(0, 4).toUpperCase();
  const textFill = variant === 'navy' ? '#071A3A' : '#FFFFFF';
  const strokeMain = variant === 'navy' ? '#0667FD' : '#38BDF8';
  const strokeSecond = variant === 'navy' ? '#38BDF8' : '#0EA5E9';
  const fontSize = monogram.length > 2 ? 22 : 29;

  if (variant === 'circle') {
    return (
      <span
        className={`inline-flex items-center justify-center rounded-full bg-[#06244C]/90 border border-white/40 shadow-sm shrink-0 ${className}`}
        style={{ width: size, height: size }}
      >
        <svg viewBox="0 0 64 48" className="w-[74%] h-[74%]" aria-hidden="true">
          <path d="M8 35 C18 42, 48 25, 57 11" fill="none" stroke="#38BDF8" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M5 31 C16 45, 50 32, 59 14" fill="none" stroke="#0667FD" strokeWidth="2.2" strokeLinecap="round" />
          <text
            x="31"
            y="34"
            textAnchor="middle"
            fontFamily="'Plus Jakarta Sans', sans-serif"
            fontWeight="800"
            fontStyle="italic"
            fontSize={monogram.length > 2 ? 21 : 27}
            fill="#FFFFFF"
            letterSpacing="-1.5"
          >
            {monogram}
          </text>
        </svg>
      </span>
    );
  }

  return (
    <svg
      viewBox="0 0 68 48"
      width={size}
      height={Math.round(size * 0.7)}
      className={`shrink-0 ${className}`}
      aria-label={`${monogram} monogram`}
    >
      <path d="M7 36 C19 44, 50 26, 61 10" fill="none" stroke={strokeMain} strokeWidth="3.4" strokeLinecap="round" />
      <path d="M4 31 C16 47, 52 33, 63 14" fill="none" stroke={strokeSecond} strokeWidth="2.2" strokeLinecap="round" />
      <text
        x="33"
        y="35"
        textAnchor="middle"
        fontFamily="'Plus Jakarta Sans', sans-serif"
        fontWeight="800"
        fontStyle="italic"
        fontSize={fontSize}
        fill={textFill}
        letterSpacing="-1.8"
      >
        {monogram}
      </text>
    </svg>
  );
}

export function SocialIcon({ platform, className = 'w-4 h-4' }: { platform: string; className?: string }) {
  switch (platform) {
    case 'facebook':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M13.5 22v-8h2.7l.4-3h-3.1V9.1c0-.9.3-1.5 1.6-1.5H16.7V4.9c-.3 0-1.3-.1-2.4-.1-2.4 0-4 1.4-4 4.1V11H7.6v3h2.7v8h3.2z" />
        </svg>
      );
    case 'instagram':
      return (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className={className} aria-hidden="true">
          <rect x="3" y="3" width="18" height="18" rx="5" />
          <circle cx="12" cy="12" r="4" />
          <circle cx="17.5" cy="6.5" r="1" fill="currentColor" stroke="none" />
        </svg>
      );
    case 'youtube':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M21.6 7.2a2.8 2.8 0 0 0-2-2C17.9 4.7 12 4.7 12 4.7s-5.9 0-7.6.5a2.8 2.8 0 0 0-2 2C2 8.9 2 12 2 12s0 3.1.4 4.8a2.8 2.8 0 0 0 2 2c1.7.5 7.6.5 7.6.5s5.9 0 7.6-.5a2.8 2.8 0 0 0 2-2c.4-1.7.4-4.8.4-4.8s0-3.1-.4-4.8zM10 15.1V8.9l5.2 3.1-5.2 3.1z" />
        </svg>
      );
    case 'tiktok':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M16.6 5.82s.51.5 0 0A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5c-1.42 0-2.6-1.16-2.6-2.6 0-1.72 1.66-3.01 3.37-2.48V9.66c-3.45-.46-6.47 2.22-6.47 5.64 0 3.33 2.76 5.7 5.69 5.7 3.14 0 5.69-2.55 5.69-5.7V9.01a7.35 7.35 0 0 0 4.3 1.38V7.3s-1.88.09-3.24-1.48z" />
        </svg>
      );
    case 'linkedin':
      return (
        <svg viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden="true">
          <path d="M6.94 8.5H3.56V19.5h3.38V8.5zM5.25 3.5a1.96 1.96 0 1 0 0 3.92 1.96 1.96 0 0 0 0-3.92zM20.44 13.02c0-3.08-1.64-4.52-3.83-4.52-1.77 0-2.56.97-3 1.65V8.5h-3.37c.04.97 0 11 0 11h3.37v-6.14c0-.33.02-.66.12-.9.26-.66.86-1.34 1.87-1.34 1.32 0 1.85 1 1.85 2.48v5.9h3.39v-6.48z" />
        </svg>
      );
    default:
      return null;
  }
}

export function FileTypeBadge({ fileType }: { fileType: string }) {
  const upper = fileType.toUpperCase();
  const styles =
    upper === 'PDF'
      ? 'bg-[#FEE2E2] text-[#DC2626] dark:bg-red-950/60 dark:text-red-400'
      : upper === 'DOCX'
      ? 'bg-[#DBEAFE] text-[#2563EB] dark:bg-blue-950/60 dark:text-blue-400'
      : upper === 'PPTX'
      ? 'bg-[#FFEDD5] text-[#EA580C] dark:bg-orange-950/60 dark:text-orange-400'
      : 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300';

  return (
    <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 font-bold text-[10px] tracking-tight ${styles}`}>
      {upper}
    </div>
  );
}
