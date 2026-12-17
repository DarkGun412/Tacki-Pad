import React from 'react';
import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { TackiWordmark } from './Logo';

export interface Crumb {
  label: string;
  to?: string;
}

export const Breadcrumbs: React.FC<{ items: Crumb[]; className?: string }> = ({
  items,
  className = '',
}) => (
  <nav aria-label="Breadcrumb" className={`flex items-center gap-1.5 text-sm min-w-0 ${className}`}>
    {items.map((c, i) => {
      const last = i === items.length - 1;
      const isBrand = i === 0 && c.label === 'TackiPad';
      const content = isBrand ? (
        <TackiWordmark compact inheritColor className="text-[15.5px]" />
      ) : (
        c.label
      );
      return (
        <React.Fragment key={`${c.label}${i}`}>
          {i > 0 && <ChevronRight className="w-3.5 h-3.5 text-muted/70 shrink-0" />}
          {c.to && !last ? (
            <Link
              to={c.to}
              aria-label={isBrand ? 'TackiPad หน้าแรก' : undefined}
              className={
                isBrand
                  ? 'inline-flex items-center py-0.5 text-muted hover:text-ink transition-colors shrink-0'
                  : 'text-muted hover:text-ink transition-colors truncate max-w-[10rem]'
              }
            >
              {content}
            </Link>
          ) : (
            <span
              aria-current={last ? 'page' : undefined}
              className={
                isBrand
                  ? `inline-flex items-center py-0.5 shrink-0 ${last ? 'text-ink' : 'text-muted'}`
                  : `truncate max-w-[14rem] ${last ? 'text-ink font-medium' : 'text-muted'}`
              }
            >
              {content}
            </span>
          )}
        </React.Fragment>
      );
    })}
  </nav>
);
