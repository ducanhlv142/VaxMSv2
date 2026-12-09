import { useState } from 'react';

/**
 * A photo from /public/images when it exists, else a drawn placeholder in the brand colours.
 * Drop royalty-free photos (Unsplash/Pexels/CDC PHIL) at the same paths to replace them.
 */
export function Photo({ src, alt, className, kind = 'clinic' }: { src: string; alt: string; className?: string; kind?: 'clinic' | 'desk' | 'care' | 'hero' }) {
  const [failed, setFailed] = useState(false);
  if (!failed) return <img src={src} alt={alt} className={`object-cover ${className ?? ''}`} onError={() => setFailed(true)} loading="lazy" />;
  return <Placeholder kind={kind} className={className} label={alt} />;
}

function Placeholder({ kind, className, label }: { kind: string; className?: string; label: string }) {
  return (
    <div role="img" aria-label={label} className={`relative overflow-hidden bg-[#DCE6F8] ${className ?? ''}`}>
      <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full" aria-hidden>
        <circle cx="330" cy="40" r="120" fill="#C7D6F5" />
        <circle cx="60" cy="280" r="90" fill="#E7EEFA" />
        {kind === 'desk' ? (
          <g>
            <rect x="80" y="170" width="240" height="70" rx="14" fill="#1A56E8" />
            <rect x="80" y="160" width="240" height="22" rx="8" fill="#0A1F4D" />
            <rect x="150" y="95" width="100" height="62" rx="10" fill="#FFFFFF" />
            <rect x="162" y="108" width="50" height="8" rx="4" fill="#8FB2FF" />
            <rect x="162" y="124" width="76" height="8" rx="4" fill="#E4EAF4" />
            <circle cx="290" cy="120" r="22" fill="#FFFFFF" />
            <path d="M281 120l6 6 12-13" stroke="#10B981" strokeWidth="5" fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </g>
        ) : kind === 'care' ? (
          <g>
            <rect x="90" y="80" width="220" height="150" rx="22" fill="#FFFFFF" />
            <path d="M200 120c-14-22-50-12-46 14 3 22 46 46 46 46s43-24 46-46c4-26-32-36-46-14z" fill="#1A56E8" />
            <rect x="120" y="200" width="160" height="10" rx="5" fill="#E4EAF4" />
          </g>
        ) : (
          <g>
            <rect x="150" y="60" width="100" height="190" rx="22" fill="#FFFFFF" />
            <rect x="170" y="44" width="60" height="26" rx="8" fill="#0A1F4D" />
            <rect x="166" y="120" width="68" height="110" rx="12" fill="#1A56E8" />
            <rect x="166" y="120" width="68" height="34" rx="12" fill="#8FB2FF" />
            <path d="M200 160v40M180 180h40" stroke="#FFFFFF" strokeWidth="8" strokeLinecap="round" />
          </g>
        )}
      </svg>
    </div>
  );
}
