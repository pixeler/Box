import React from 'react';

/**
 * The assistant character: built directly on the app's own 3D kraft Box icon
 * (`/Boxs/assistant-box.png`) with an animated expressive face (eyes, cheeks
 * and mouth/lips) seated naturally on the box lid.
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
  curious: { dx: 1.4, dy: -0.7 },
  thinking: { dx: -1.4, dy: -1.8 },
  typing: { dx: -1.2, dy: 1.2 },
  happy: { dx: 0, dy: -0.6 },
  grin: { dx: 0, dy: -0.8 },
  sleepy: { dx: 0, dy: 1.0 },
  wink: { dx: 0.5, dy: -0.4 },
  nod: { dx: 0, dy: 0.5 },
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

const INK = '#281b10';
const CHEEK = '#de6f59';
const TONGUE = '#e37868';

export const AssistantMark: React.FC<AssistantMarkProps> = ({
  className,
  mood,
  awake = false,
}) => {
  const resolved: AssistantMood = mood ?? (awake ? 'thinking' : 'idle');
  const look = eyeLook[resolved];
  const asleep = resolved === 'sleepy';
  const winking = resolved === 'wink';
  const wideEyes = resolved === 'curious' || resolved === 'oops';
  const rx = wideEyes ? 3.25 : 2.95;
  const ry = wideEyes ? 3.55 : 3.25;
  const cheekOpacity =
    resolved === 'happy' || resolved === 'grin' || resolved === 'wink'
      ? 0.44
      : asleep || resolved === 'thinking' || resolved === 'oops'
      ? 0.16
      : 0.28;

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
      {/* The app's own 3D kraft box icon */}
      <image
        href="/Boxs/assistant-box.png"
        x="0"
        y="0"
        width="64"
        height="64"
        preserveAspectRatio="xMidYMid meet"
      />

      {/* Face seated naturally on the flat top lid (y ≈ 4..44, center x ≈ 31.6) */}
      <g className="assistant-mark__face">
        {/* Soft warm cheeks */}
        <g fill={CHEEK} opacity={cheekOpacity} style={{ transition: 'opacity 200ms ease' }}>
          <ellipse cx="16.4" cy="27.8" rx="3.3" ry="1.8" />
          <ellipse cx="46.8" cy="27.8" rx="3.3" ry="1.8" />
        </g>

        {/* Eyes with smooth look-direction (outer) and organic blinking (inner) */}
        <g
          style={{
            transform: `translate(${look.dx}px, ${look.dy}px)`,
            transition: 'transform 220ms cubic-bezier(0.16, 1, 0.3, 1)',
          }}
        >
          <g className="assistant-mark__eyes">
            {asleep ? (
              <g stroke={INK} strokeWidth="2.35" strokeLinecap="round">
                <path d="M19.4 23.2c1.6 2.1 4.6 2.1 6.2 0" />
                <path d="M37.6 23.2c1.6 2.1 4.6 2.1 6.2 0" />
              </g>
            ) : winking ? (
              <>
                <g>
                  <ellipse cx="22.5" cy="22.8" rx={rx} ry={ry} fill={INK} />
                  <circle cx="21.4" cy="21.5" r="1.05" fill="#fffaf2" opacity="0.88" />
                  <circle cx="23.7" cy="24.0" r="0.45" fill="#fffaf2" opacity="0.55" />
                </g>
                <path
                  d="M37.4 23.6c1.5-2.5 4.9-2.5 6.4 0"
                  stroke={INK}
                  strokeWidth="2.4"
                  strokeLinecap="round"
                />
              </>
            ) : (
              <>
                <g>
                  <ellipse cx="22.5" cy="22.8" rx={rx} ry={ry} fill={INK} />
                  <circle cx="21.4" cy="21.5" r="1.05" fill="#fffaf2" opacity="0.88" />
                  <circle cx="23.7" cy="24.0" r="0.45" fill="#fffaf2" opacity="0.55" />
                </g>
                <g>
                  <ellipse cx="40.7" cy="22.8" rx={rx} ry={ry} fill={INK} />
                  <circle cx="39.6" cy="21.5" r="1.05" fill="#fffaf2" opacity="0.88" />
                  <circle cx="41.9" cy="24.0" r="0.45" fill="#fffaf2" opacity="0.55" />
                </g>
              </>
            )}
          </g>
        </g>

        {/* Expressive mouth & subtle lower lip */}
        {resolved === 'happy' && (
          <g>
            <path
              d="M25.0 29.8c1.8 5.8 11.4 5.8 13.2 0a1.1 1.1 0 0 0-1.1-1.3H26.1a1.1 1.1 0 0 0-1.1 1.3Z"
              fill={INK}
            />
            <path d="M28.4 33.4c1.6-1.4 4.8-1.4 6.4 0-1.7 1.4-4.7 1.4-6.4 0Z" fill={TONGUE} />
          </g>
        )}

        {resolved === 'grin' && (
          <g>
            <path
              d="M24.2 29.4c2.1 6.7 12.7 6.7 14.8 0a1.0 1.0 0 0 0-1.0-1.2H25.2a1.0 1.0 0 0 0-1.0 1.2Z"
              fill={INK}
            />
            <path d="M26.6 29.2h10.0c-.4 1.3-1.4 1.8-5.0 1.8s-4.6-.5-5.0-1.8Z" fill="#fffaf2" opacity="0.9" />
            <path d="M28.5 33.7c1.6-1.2 4.6-1.2 6.2 0-1.7 1.3-4.5 1.3-6.2 0Z" fill={TONGUE} />
          </g>
        )}

        {resolved === 'wink' && (
          <g>
            <path
              d="M26.6 30.2c2.1 3.2 8.2 3.1 10.2-0.3"
              stroke={INK}
              strokeWidth="2.35"
              strokeLinecap="round"
            />
            <path
              d="M29.7 33.6c1.2 0.6 2.8 0.6 4.0 0"
              stroke={INK}
              strokeOpacity="0.32"
              strokeWidth="1.35"
              strokeLinecap="round"
            />
          </g>
        )}

        {resolved === 'nod' && (
          <g>
            <path
              d="M27.0 30.4c2.0 2.7 7.2 2.7 9.2 0"
              stroke={INK}
              strokeWidth="2.35"
              strokeLinecap="round"
            />
            <path
              d="M29.6 33.6c1.2 0.6 2.8 0.6 4.0 0"
              stroke={INK}
              strokeOpacity="0.3"
              strokeWidth="1.3"
              strokeLinecap="round"
            />
          </g>
        )}

        {resolved === 'curious' && (
          <g>
            <ellipse cx="31.6" cy="31.4" rx="2.6" ry="3.1" fill={INK} />
            <ellipse cx="31.6" cy="32.7" rx="1.4" ry="0.9" fill={TONGUE} opacity="0.85" />
          </g>
        )}

        {resolved === 'thinking' && (
          <path
            d="M28.2 31.6c1.9-1.0 4.9-1.0 6.8 0"
            stroke={INK}
            strokeWidth="2.3"
            strokeLinecap="round"
          />
        )}

        {resolved === 'typing' && (
          <g>
            <ellipse cx="31.6" cy="31.6" rx="2.0" ry="2.4" fill={INK} />
            <ellipse cx="31.6" cy="32.6" rx="1.0" ry="0.65" fill={TONGUE} opacity="0.8" />
          </g>
        )}

        {resolved === 'oops' && (
          <path
            d="M26.2 32.0q2.7-2.2 5.4 0t5.4 0"
            stroke={INK}
            strokeWidth="2.25"
            strokeLinecap="round"
          />
        )}

        {resolved === 'sleepy' && (
          <path
            d="M28.8 31.6c1.6 1.1 4.0 1.1 5.6 0"
            stroke={INK}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        )}

        {resolved === 'idle' && (
          <g>
            <path
              d="M26.6 30.2c2.2 3.1 7.8 3.1 10.0 0"
              stroke={INK}
              strokeWidth="2.35"
              strokeLinecap="round"
            />
            <path
              d="M29.6 33.7c1.2 0.65 2.8 0.65 4.0 0"
              stroke={INK}
              strokeOpacity="0.32"
              strokeWidth="1.35"
              strokeLinecap="round"
            />
          </g>
        )}
      </g>

      {asleep && (
        <g fill="#ffffff" opacity="0.82">
          <circle cx="49" cy="14" r="2.1" />
          <circle cx="53.2" cy="9.6" r="1.35" />
        </g>
      )}
    </svg>
  );
};
