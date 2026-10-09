import React from 'react';

/** Kinora mark: a tilted 9:16 frame with a single gold light-leak across it. */
export function KinoraMark({size = 26}: {size?: number}) {
  return <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" className="kinora-mark">
    <rect x="9" y="3.5" width="14" height="25" rx="2.6" transform="rotate(12 16 16)" fill="none" stroke="currentColor" strokeWidth="2.2"/>
    <path d="M4 21.5C11 18.5 17 15 28.5 9" stroke="#F2B42E" strokeWidth="3.4" strokeLinecap="round" fill="none"/>
  </svg>;
}

export function KinoraWordmark() {
  return <span className="wordmark"><KinoraMark/><span className="wordmark-text">Kinora</span></span>;
}
