import React, { useMemo } from 'react';
import { sanitizeRichHtml } from '../../utils/richText';

interface RichTextContentProps {
  content: string;
  contentHtml?: string;
  /** Compact typography & clamping for board cards */
  compact?: boolean;
  /** Optional extra classes */
  className?: string;
  /** Whether URLs should become clickable links (disable on clickable card previews if desired) */
  linkify?: boolean;
}

export const RichTextContent: React.FC<RichTextContentProps> = ({
  content,
  contentHtml,
  compact = false,
  className = '',
  linkify = false,
}) => {
  const safeHtml = useMemo(() => {
    if (!contentHtml || !contentHtml.trim()) return '';
    return sanitizeRichHtml(contentHtml, { linkifyUrls: linkify });
  }, [contentHtml, linkify]);

  if (safeHtml) {
    return (
      <div
        className={`rich-content ${compact ? 'rich-content-compact' : ''} ${className}`}
        onClick={(e) => {
          if ((e.target as HTMLElement)?.tagName === 'A') {
            e.stopPropagation();
          }
        }}
        dangerouslySetInnerHTML={{ __html: safeHtml }}
      />
    );
  }

  if (!content) return null;

  return (
    <p
      className={`whitespace-pre-wrap break-words leading-relaxed ${
        compact ? 'text-xs text-ink/90 line-clamp-6' : 'text-sm text-ink/90'
      } ${className}`}
    >
      {content}
    </p>
  );
};
