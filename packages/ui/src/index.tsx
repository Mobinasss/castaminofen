import type { ReactNode } from 'react';

export function Pagination({
  page,
  pageSize,
  total,
  onPage,
  labelPrev,
  labelNext
}: {
  page: number;
  pageSize: number;
  total: number;
  onPage: (page: number) => void;
  labelPrev: string;
  labelNext: string;
}) {
  const lastPage = Math.max(1, Math.ceil(total / Math.max(1, pageSize)));
  return (
    <nav className="ui-pagination" aria-label="Pagination">
      <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)}>{labelPrev}</button>
      <span>{page} / {lastPage}</span>
      <button type="button" disabled={page >= lastPage} onClick={() => onPage(page + 1)}>{labelNext}</button>
    </nav>
  );
}

export function Dialog({
  open,
  title,
  description,
  onClose,
  footer,
  children,
  tone = 'neutral'
}: {
  open: boolean;
  title: string;
  description?: string;
  onClose: () => void;
  footer?: ReactNode;
  children?: ReactNode;
  tone?: 'neutral' | 'danger';
}) {
  if (!open) return null;
  return (
    <div className="ui-dialog-backdrop" role="presentation" onMouseDown={onClose}>
      <section className={`ui-dialog ui-dialog--${tone}`} role="dialog" aria-modal="true" aria-label={title} onMouseDown={(event) => event.stopPropagation()}>
        <h2>{title}</h2>
        {description && <p>{description}</p>}
        {children}
        {footer && <footer>{footer}</footer>}
      </section>
    </div>
  );
}
