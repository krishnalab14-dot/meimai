import React, { useId } from 'react';

interface MeimaiLogoProps {
  className?: string;
  ariaHidden?: boolean;
}

export const MeimaiLogo: React.FC<MeimaiLogoProps> = ({
  className = 'w-10 h-10',
  ariaHidden = true,
}) => {
  const uid = useId().replace(/:/g, '');
  const bgId = `meimai-bg-${uid}`;
  const flId = `meimai-fl-${uid}`;

  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 512 512"
      className={className}
      aria-hidden={ariaHidden}
    >
      <defs>
        <linearGradient id={bgId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#B45309" />
          <stop offset="1" stopColor="#E8890C" />
        </linearGradient>
        <linearGradient id={flId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFFBEB" />
          <stop offset="1" stopColor="#FCD34D" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="112" fill={`url(#${bgId})`} />
      <path
        d="M256 78C290 122 312 154 312 188C312 220 288 242 256 242C224 242 200 220 200 188C200 154 222 122 256 78Z"
        fill={`url(#${flId})`}
      />
      <path
        d="M256 148C270 168 280 183 280 200C280 216 269 227 256 227C243 227 232 216 232 200C232 183 242 168 256 148Z"
        fill="#D97706"
      />
      <path
        d="M256 394C214 360 152 352 96 366L96 270C152 256 214 264 256 298Z"
        fill="#FFF7ED"
      />
      <path
        d="M256 394C298 360 360 352 416 366L416 270C360 256 298 264 256 298Z"
        fill="#FFF7ED"
      />
      <path
        d="M256 298L256 394"
        stroke="#B45309"
        strokeWidth="6"
        strokeLinecap="round"
        opacity=".35"
      />
      <path
        d="M84 380C148 366 214 376 256 414C298 376 364 366 428 380L428 400C364 388 298 398 256 434C214 398 148 388 84 400Z"
        fill="#FFF7ED"
        opacity=".6"
      />
    </svg>
  );
};
