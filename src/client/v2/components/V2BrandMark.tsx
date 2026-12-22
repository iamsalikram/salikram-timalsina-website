import React from 'react';

export function V2BrandLogo({
  variant = 'light',
  name = 'Salikram Timalsina',
  tagline,
  logoUrl,
  mobileLogoUrl,
  compact = false,
  className = '',
}: {
  variant?: 'light' | 'dark';
  name?: string;
  tagline?: string;
  logoUrl?: string;
  mobileLogoUrl?: string;
  compact?: boolean;
  className?: string;
}) {
  const strokeColor = variant === 'dark' ? '#FFFFFF' : '#081B32';
  const textColor = variant === 'dark' ? 'text-white' : 'text-[#081B32] dark:text-white';
  const safeLogo = String(logoUrl || '').trim();
  const safeMobileLogo = String(mobileLogoUrl || '').trim();

  return (
    <span className={`inline-flex items-center gap-3 shrink-0 select-none ${className}`}>
      {safeMobileLogo && (
        <img
          src={safeMobileLogo}
          alt={name}
          referrerPolicy="no-referrer"
          className={`sm:hidden ${compact ? 'h-8 max-w-[96px]' : 'h-9 max-w-[116px]'} w-auto object-contain shrink-0`}
        />
      )}
      {safeLogo ? (
        <img
          src={safeLogo}
          alt={name}
          referrerPolicy="no-referrer"
          className={`${safeMobileLogo ? 'hidden sm:block ' : ''}${compact ? 'h-8 max-w-[120px]' : 'h-10 max-w-[148px]'} w-auto object-contain shrink-0`}
        />
      ) : (
        <svg
          width={compact ? 46 : 58}
          height={compact ? 30 : 38}
          viewBox="0 0 116 74"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          aria-hidden="true"
          className={`${safeMobileLogo ? 'hidden sm:block ' : ''}shrink-0`}
        >
        {/* Rising sun */}
        <circle cx="72" cy="24" r="10.5" fill="#FF7000" />
        {/* Stylized Himalayan mountain peaks */}
        <path
          d="M44 38 L58 22 L68 33 L82 14 L106 39"
          stroke="#FF7000"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M52 38 L66 25 L75 34 L86 21 L100 38"
          stroke="#FF9E44"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.85"
        />
        {/* Italic Serif ST Monogram */}
        <text
          x="6"
          y="63"
          fill={strokeColor}
          fontFamily="Lora, Georgia, serif"
          fontStyle="italic"
          fontWeight="700"
          fontSize="56"
          letterSpacing="-3"
          className={variant === 'light' ? 'dark:fill-white' : ''}
        >
          ST
        </text>
        </svg>
      )}
      <span className="h-7 w-[2px] bg-[#FF7000] shrink-0" aria-hidden="true" />
      <span className="flex flex-col leading-tight min-w-0">
        <span className={`font-v2-serif font-bold tracking-tight whitespace-nowrap ${compact ? 'text-base' : 'text-[19px]'} ${textColor}`}>
          {name}
        </span>
        {tagline && (
          <span className={`text-[11px] leading-snug mt-0.5 ${variant === 'dark' ? 'text-slate-300' : 'text-[#64748B] dark:text-slate-400'}`}>
            {tagline}
          </span>
        )}
      </span>
    </span>
  );
}

export function V2Signature({
  customUrl,
  name = 'Salikram Timalsina',
  color = '#081B32',
  className = 'w-36 h-11',
}: {
  customUrl?: string;
  name?: string;
  color?: string;
  className?: string;
}) {
  if (customUrl) {
    return (
      <img
        src={customUrl}
        alt={`${name} signature`}
        referrerPolicy="no-referrer"
        className={`${className} object-contain`}
      />
    );
  }
  return (
    <svg
      viewBox="0 0 220 62"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label={`${name} signature`}
    >
      <path
        d="M28 18C18 10 8 18 14 27C20 35 34 33 32 43C30 52 12 52 9 44"
        stroke={color}
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M38 40C42 32 50 32 48 41C47 45 52 44 56 38C60 32 66 15 67 12C68 9 62 34 65 42C68 47 75 40 77 35C77 35 76 43 81 42C86 41 91 18 93 13C93 13 89 35 90 42C91 45 97 34 103 31C100 35 96 38 95 39C99 39 103 42 108 41C113 40 117 31 120 31C121 31 121 41 126 40C131 39 134 32 138 34C142 36 144 41 149 38C153 35 156 32 160 35C163 37 167 41 174 37C181 33 191 31 206 32"
        stroke={color}
        strokeWidth="2.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M18 54C74 47 132 45 204 43"
        stroke={color}
        strokeWidth="1.4"
        strokeLinecap="round"
        opacity="0.72"
      />
    </svg>
  );
}
