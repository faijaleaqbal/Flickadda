import Link from 'next/link';
import type { ReactNode } from 'react';

interface EmptyStateProps {
  title: string;
  description?: string;
  action?: { href: string; label: string };
  children?: ReactNode;
  compact?: boolean;
}

/**
 * Shared empty state for "no results", empty watchlists and missing sections.
 */
export function EmptyState({ title, description, action, children, compact = false }: EmptyStateProps) {
  return (
    <div className={`empty-state${compact ? ' empty-state-compact' : ''}`} role="status">
      <span className="empty-state-mark" aria-hidden="true">
        <svg viewBox="0 0 24 24" width={26} height={26} fill="currentColor" focusable="false">
          <path d="M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1zm1 2v2h2V7zm12 0v2h2V7zM5 11v2h2v-2zm12 0v2h2v-2zM5 15v2h2v-2zm12 0v2h2v-2z" />
        </svg>
      </span>
      <h2 className="empty-state-title">{title}</h2>
      {description ? <p className="empty-state-text">{description}</p> : null}
      {children}
      {action ? (
        <Link href={action.href} className="sort-pill empty-state-action">
          {action.label}
        </Link>
      ) : null}
    </div>
  );
}
