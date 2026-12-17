import React, { useId } from 'react';
import { Palette } from 'lucide-react';
import { getFolderColor, getFolderIconComponent } from '../../config/folderStyles';
import { Tooltip } from '../ui/Tooltip';

interface FolderCardProps {
  name: string;
  boardCount: number;
  subfolderCount?: number;
  color?: string;
  icon?: string | null;
  selected?: boolean;
  dropActive?: boolean;
  onOpen: () => void;
  onCustomize?: () => void;
  onContextMenu?: (e: React.MouseEvent) => void;
  draggableProps?: React.HTMLAttributes<HTMLDivElement>;
}

/**
 * macOS-inspired 3D desktop folder illustration supporting 12 custom colors
 * and a debossed center emblem icon on the front pocket.
 */
export const FolderArt: React.FC<{
  hasContent?: boolean;
  color?: string;
  icon?: string | null;
  size?: 'md' | 'lg';
}> = ({ hasContent = true, color, icon, size = 'md' }) => {
  const uid = useId().replace(/:/g, '');
  const frontId = `folder-front-${uid}`;
  const backId = `folder-back-${uid}`;
  const shadowId = `folder-doc-${uid}`;

  const palette = getFolderColor(color);
  const CenterIcon = getFolderIconComponent(icon);

  const dims = size === 'lg' ? 'w-44 h-36' : 'w-36 h-28';
  const iconDims = size === 'lg' ? 'w-10 h-10' : 'w-8 h-8';

  return (
    <div className={`relative ${dims} flex items-center justify-center select-none`}>
      <svg
        viewBox="0 0 160 120"
        className="w-full h-full drop-shadow-md overflow-visible"
        aria-hidden
      >
        <defs>
          <linearGradient id={frontId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={palette.frontTop} />
            <stop offset="100%" stopColor={palette.frontBottom} />
          </linearGradient>
          <linearGradient id={backId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor={palette.backTop} />
            <stop offset="100%" stopColor={palette.backBottom} />
          </linearGradient>
          <filter id={shadowId} x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="2" stdDeviation="3" floodOpacity="0.22" />
          </filter>
        </defs>

        {/* Back flap with tab */}
        <path
          d="M 14 30 
             Q 14 20, 24 20 
             L 58 20 
             Q 65 20, 71 27 
             L 78 34 
             L 136 34 
             Q 146 34, 146 44 
             L 146 102 
             Q 146 110, 136 110 
             L 24 110 
             Q 14 110, 14 102 Z"
          fill={`url(#${backId})`}
        />

        {/* Documents peeking out of the folder */}
        {hasContent && (
          <g filter={`url(#${shadowId})`}>
            {/* Back document */}
            <g transform="rotate(-6 52 46)">
              <rect
                x="30"
                y="18"
                width="62"
                height="58"
                rx="6"
                className="fill-neutral-200 dark:fill-neutral-300"
              />
              <rect x="38" y="26" width="30" height="3.5" rx="1.7" className="fill-neutral-400/80" />
              <rect x="38" y="34" width="46" height="2.5" rx="1.2" className="fill-neutral-400/60" />
              <rect x="38" y="40" width="38" height="2.5" rx="1.2" className="fill-neutral-400/60" />
            </g>

            {/* Front document */}
            <g transform="rotate(4 88 50)">
              <rect
                x="58"
                y="14"
                width="66"
                height="62"
                rx="6"
                className="fill-white dark:fill-neutral-100"
              />
              <path d="M 112 14 L 124 26 L 112 26 Z" className="fill-neutral-200" />
              <rect
                x="66"
                y="22"
                width="22"
                height="12"
                rx="3"
                className="fill-neutral-800 dark:fill-neutral-900"
              />
              <text
                x="77"
                y="31"
                fontSize="7.5"
                fontWeight="bold"
                fill="white"
                textAnchor="middle"
                fontFamily="sans-serif"
              >
                DOC
              </text>
              <rect x="66" y="40" width="48" height="3" rx="1.5" className="fill-neutral-300" />
              <rect x="66" y="47" width="42" height="3" rx="1.5" className="fill-neutral-300" />
              <rect x="66" y="54" width="32" height="3" rx="1.5" className="fill-neutral-300" />
            </g>
          </g>
        )}

        {/* Front folder pocket */}
        <path
          d="M 14 56 
             Q 14 48, 24 48 
             L 136 48 
             Q 146 48, 146 56 
             L 146 102 
             Q 146 110, 136 110 
             L 24 110 
             Q 14 110, 14 102 Z"
          fill={`url(#${frontId})`}
        />

        {/* Top bevel highlight line on front flap */}
        <path
          d="M 24 49 L 136 49"
          stroke={palette.bevel}
          strokeWidth="1.25"
          strokeLinecap="round"
        />

        {/* Subtle debossed brand text only when no center icon is set */}
        {!CenterIcon && (
          <text
            x="80"
            y="83"
            fontSize="10.5"
            fontWeight="600"
            letterSpacing="0.1em"
            fill={palette.emblem}
            textAnchor="middle"
            fontFamily="system-ui, -apple-system, sans-serif"
          >
            TACKIPAD
          </text>
        )}
      </svg>

      {/* macOS-style debossed center emblem on front pocket */}
      {CenterIcon && (
        <span
          aria-hidden
          style={{
            color: palette.emblem,
            filter: palette.emblemShadow,
          }}
          className="pointer-events-none absolute top-[66%] left-1/2 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center transition-all duration-200"
        >
          <CenterIcon className={iconDims} strokeWidth={1.85} />
        </span>
      )}
    </div>
  );
};

export const FolderCard: React.FC<FolderCardProps> = ({
  name,
  boardCount,
  subfolderCount = 0,
  color,
  icon,
  selected = false,
  dropActive = false,
  onOpen,
  onCustomize,
  onContextMenu,
  draggableProps,
}) => (
  <div
    role="button"
    tabIndex={0}
    onClick={onOpen}
    onKeyDown={(e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onOpen();
      }
    }}
    onContextMenu={onContextMenu}
    aria-label={`Open folder ${name}`}
    {...draggableProps}
    className={`group relative flex flex-col items-center justify-between text-center p-4 rounded-2xl card-3d cursor-pointer outline-none ${
      dropActive
        ? 'ring-2 ring-ink/80'
        : selected
        ? 'ring-2 ring-ink/30'
        : ''
    }`}
  >
    {/* Quick customize button on hover (macOS folder color & emblem) */}
    {onCustomize && (
      <div className="absolute top-2.5 right-2.5 z-10 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
        <Tooltip label="ปรับแต่งสี & ไอคอน" side="top">
          <button
            type="button"
            aria-label={`ปรับแต่งโฟลเดอร์ ${name}`}
            onClick={(e) => {
              e.stopPropagation();
              onCustomize();
            }}
            className="w-7 h-7 rounded-lg btn-3d btn-3d-light flex items-center justify-center text-muted hover:text-ink"
          >
            <Palette className="w-3.5 h-3.5" />
          </button>
        </Tooltip>
      </div>
    )}

    <div className="pt-1 pb-1">
      <FolderArt hasContent={boardCount > 0} color={color} icon={icon} />
    </div>
    <div className="w-full mt-2 min-w-0">
      <p className="text-sm font-semibold text-ink truncate tracking-tight">{name}</p>
      <p className="text-[11px] text-muted mt-0.5 truncate">
        {boardCount} กระดาน
        {subfolderCount > 0 && ` · ${subfolderCount} โฟลเดอร์ย่อย`}
      </p>
    </div>
  </div>
);
