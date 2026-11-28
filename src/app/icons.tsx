const s = { fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export const Mark = () => (
  <svg viewBox="0 0 28 28" aria-hidden="true">
    <circle cx="14" cy="14" r="11.5" fill="none" stroke="var(--overprint)" strokeWidth="3" />
    <path d="M14 8.5 19 17.5H9Z" fill="var(--ink)" />
  </svg>
);
export const Device = () => (
  <svg viewBox="0 0 24 24" {...s} aria-hidden="true">
    <rect x="6" y="6" width="12" height="12" rx="2" />
    <path d="M9 2v3M15 2v3M9 19v3M15 19v3M2 9h3M2 15h3M19 9h3M19 15h3" />
  </svg>
);
export const Cloud = () => (
  <svg viewBox="0 0 24 24" {...s} aria-hidden="true">
    <path d="M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.2 9.1 4.5 4.5 0 0 0 7 18Z" />
  </svg>
);
export const Check = () => (
  <svg viewBox="0 0 24 24" {...s} strokeWidth={3} aria-hidden="true">
    <path d="m5 12.5 4.5 4.5L19 7.5" />
  </svg>
);
export const PhotoIcon = () => (
  <svg viewBox="0 0 24 24" {...s} aria-hidden="true">
    <rect x="3" y="5" width="18" height="14" rx="2" />
    <circle cx="9" cy="10" r="1.6" />
    <path d="m21 16-5-5-9 8" />
  </svg>
);
export const Stop = () => (
  <svg viewBox="0 0 24 24" {...s} aria-hidden="true">
    <circle cx="12" cy="12" r="9" />
    <path d="m5.6 5.6 12.8 12.8" />
  </svg>
);
export const Hourglass = () => (
  <svg viewBox="0 0 24 24" {...s} aria-hidden="true">
    <path d="M7 3h10M7 21h10M8 3c0 5 8 5 8 9s-8 4-8 9M16 3c0 5-8 5-8 9" />
  </svg>
);
export const Offline = () => (
  <svg viewBox="0 0 24 24" {...s} aria-hidden="true">
    <path d="M2 8.8a15 15 0 0 1 4.2-2.6M9.8 5.2A15 15 0 0 1 22 8.8M5 12.5a10 10 0 0 1 3.2-2M15 10.3a10 10 0 0 1 4 2.2M8.5 16a5 5 0 0 1 7 0M12 20h.01M3 3l18 18" />
  </svg>
);
export const Download = () => (
  <svg viewBox="0 0 24 24" {...s} aria-hidden="true">
    <path d="M12 4v11M7 10.5l5 5 5-5M5 20h14" />
  </svg>
);
export const Hide = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <rect x="3" y="3" width="8" height="8" rx="1" fill="currentColor" />
    <rect x="13" y="13" width="8" height="8" rx="1" fill="currentColor" />
    <rect x="13" y="3" width="8" height="8" rx="1" fill="none" stroke="currentColor" strokeWidth="2" />
    <rect x="3" y="13" width="8" height="8" rx="1" fill="none" stroke="currentColor" strokeWidth="2" />
  </svg>
);
export const Back = () => (
  <svg viewBox="0 0 24 24" {...s} strokeWidth={2.4} aria-hidden="true">
    <path d="m15 5-7 7 7 7" />
  </svg>
);
export const Here = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 5 19 18H5Z" fill="var(--ink)" />
  </svg>
);
export const Eye = () => (
  <svg viewBox="0 0 24 24" {...s} aria-hidden="true">
    <path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12Z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);
export const Cross = () => (
  <svg viewBox="0 0 24 24" {...s} strokeWidth={2.4} aria-hidden="true">
    <path d="m6.5 6.5 11 11M17.5 6.5l-11 11" />
  </svg>
);
export const Code = () => (
  <svg viewBox="0 0 24 24" {...s} aria-hidden="true">
    <path d="m8.5 7-5 5 5 5M15.5 7l5 5-5 5" />
  </svg>
);
export const Pin = () => (
  <svg viewBox="0 0 24 24" {...s} aria-hidden="true">
    <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" />
    <circle cx="12" cy="10" r="2.4" />
  </svg>
);
