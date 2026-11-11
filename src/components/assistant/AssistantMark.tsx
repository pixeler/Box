import React, { useId } from 'react';

/**
 * The assistant's body: a plain rounded-square box with a cartoon face, after
 * the app's own box icon. Inline SVG plus CSS keyframes give it a small set of
 * acts — it bobs, blinks, thinks, nods, winks, grins and sulks — with no image
 * assets and no extra decoration on the box itself.
 */
export type AssistantMood =
  | 'idle'
  | 'curious'
  | 'thinking'
  | 'typing'
  | 'happy'
  | 'grin'
  | 'sleepy'
  | 'wink'
  | 'nod'
  | 'oops';

interface AssistantMarkProps {
  className?: string;
  mood?: AssistantMood;
  /** Kept for callers that only know whether the model is working. */
  awake?: boolean;
}

const eyeLook: Record<AssistantMood, { dx: number; dy: number }> = {
  idle: { dx: 0, dy: 0 },
  curious: { dx: 1.5, dy: -0.7 },
  thinking: { dx: -1.2, dy: -1.9 },
  typing: { dx: -1.4, dy: 1.1 },
  happy: { dx: 0, dy: -0.6 },
  grin: { dx: 0, dy: -0.8 },
  sleepy: { dx: 0, dy: 1.2 },
  wink: { dx: 0.6, dy: -0.4 },
  nod: { dx: 0, dy: 0.4 },
  oops: { dx: 0, dy: 0 },
};

const ACT_CLASSES: Partial<Record<AssistantMood, string>> = {
  idle: 'assistant-mark--bob',
  curious: 'assistant-mark--bob',
  thinking: 'assistant-mark--wobble',
  typing: 'assistant-mark--type',
  happy: 'assistant-mark--hop',
  grin: 'assistant-mark--hop',
  wink: 'assistant-mark--tilt',
  nod: 'assistant-mark--nod',
  oops: 'assistant-mark--shake',
  sleepy: 'assistant-mark--bob',
};

export const AssistantMark: React.FC<AssistantMarkProps> = ({
  className,
  mood,
  awake = false,
}) => {
  const uid = useId().replace(/:/g, '');
  const gradientId = `assistant-box-${uid}`;
  const grainId = `assistant-grain-${uid}`;
  const clipId = `assistant-clip-${uid}`;
  const resolved: AssistantMood = mood ?? (awake ? 'thinking' : 'idle');
  const look = eyeLook[resolved];
  const asleep = resolved === 'sleepy';
  const winking = resolved === 'wink';
  const eyeRadius = resolved === 'curious' || resolved === 'oops' ? 2.8 : 2.4;

  return (
    <svg
      viewBox="0 0 64 64"
      className={['assistant-mark', ACT_CLASSES[resolved], className || '']
        .filter(Boolean)
        .join(' ')}
      role="img"
      aria-label="دستیار باکس"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient id={gradientId} x1="14" y1="12" x2="50" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0" stopColor="#e2c6a2" />
          <stop offset="0.55" stopColor="#cfa878" />
          <stop offset="1" stopColor="#b98c5d" />
        </linearGradient>
        <clipPath id={clipId}>
          <rect x="11.5" y="11.5" width="41" height="41" rx="6" />
        </clipPath>
        {/* Kraft paper: close, even speckle, no pattern that would read as a
            printed texture at this size. */}
        <filter id={grainId} x="0" y="0" width="100%" height="100%" colorInterpolationFilters="sRGB">
          <feTurbulence type="fractalNoise" baseFrequency="0.85" numOctaves="3" stitchTiles="stitch" />
          <feColorMatrix type="saturate" values="0" />
        </filter>
      </defs>

      {/* A small carton frame; the face keeps its own size inside it. */}
      <rect x="11.5" y="11.5" width="41" height="41" rx="6" fill={`url(#${gradientId})`} />
      <g clipPath={`url(#${clipId})`} opacity="0.16" style={{ mixBlendMode: 'multiply' }}>
        <rect x="11.5" y="11.5" width="41" height="41" filter={`url(#${grainId})`} />
      </g>
      <rect
        x="12.4"
        y="12.4"
        width="39.2"
        height="39.2"
        rx="4.8"
        stroke="#ffffff"
        strokeOpacity="0.22"
        strokeWidth="1.4"
      />

      {/* The face is centred in the box, not sunk toward the bottom edge. */}
      <g className="assistant-mark__face" transform="translate(0 -3.8)">
        <g className="assistant-mark__eyes" transform={`translate(${look.dx} ${look.dy})`}>
          {asleep ? (
            <g stroke="#33261a" strokeWidth="2.2" strokeLinecap="round">
              <path d="M23.6 35.6q2.1 -2.1 4.2 0" />
              <path d="M36.2 35.6q2.1 -2.1 4.2 0" />
            </g>
          ) : winking ? (
            <>
              <circle cx="25.7" cy="35.2" r={eyeRadius} fill="#33261a" />
              <path d="M36.4 35.4h4.4" stroke="#33261a" strokeWidth="2.2" strokeLinecap="round" />
            </>
          ) : (
            <>
              <circle cx="25.7" cy="35.2" r={eyeRadius} fill="#33261a" />
              <circle cx="38.3" cy="35.2" r={eyeRadius} fill="#33261a" />
            </>
          )}
        </g>

        {resolved === 'happy' && (
          <path
            d="M25.6 39.8c1.9 4.6 10.8 4.6 12.8 0"
            stroke="#33261a"
            strokeWidth="2.4"
            strokeLinecap="round"
            fill="#33261a"
            fillOpacity="0.85"
          />
        )}
        {resolved === 'wink' && (
          <path
            d="M27.4 40.8c1.7 2.6 7.5 2.6 9.2 0"
            stroke="#33261a"
            strokeWidth="2.3"
            strokeLinecap="round"
          />
        )}
        {resolved === 'nod' && (
          <path d="M27.8 41c1.8 2 6.6 2 8.4 0" stroke="#33261a" strokeWidth="2.3" strokeLinecap="round" />
        )}
        {resolved === 'curious' && (
          <ellipse cx="32" cy="41.4" rx="2.2" ry="2.6" fill="#33261a" />
        )}
        {resolved === 'thinking' && (
          <path d="M28.6 41.6h6.8" stroke="#33261a" strokeWidth="2.2" strokeLinecap="round" />
        )}
        {resolved === 'typing' && <ellipse cx="32" cy="41.8" rx="1.7" ry="2.2" fill="#33261a" />}
        {resolved === 'grin' && (
          <path
            d="M25.6 39.6c2.2 5.8 10.6 5.8 12.8 0z"
            fill="#33261a"
            stroke="#33261a"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
        )}
        {resolved === 'oops' && (
          <path
            d="M26.8 42.6q2.6 -2 5.2 0t5.2 0"
            stroke="#33261a"
            strokeWidth="2.1"
            strokeLinecap="round"
          />
        )}
        {(resolved === 'idle' || resolved === 'sleepy') && (
          <path
            d={asleep ? 'M29 41.8h6' : 'M27.8 40.4c2.2 2.9 6.2 2.9 8.4 0'}
            stroke="#33261a"
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        )}

        {(resolved === 'happy' || resolved === 'wink' || resolved === 'grin') && (
          <g fill="#e8927c" opacity="0.4">
            <ellipse cx="21.6" cy="39" rx="2.6" ry="1.7" />
            <ellipse cx="42.4" cy="39" rx="2.6" ry="1.7" />
          </g>
        )}
      </g>

      {asleep && (
        <g fill="#ffffff" opacity="0.8">
          <circle cx="47" cy="19" r="2" />
          <circle cx="50.5" cy="15" r="1.3" />
        </g>
      )}
    </svg>
  );
};
