'use client';

import { Dialog } from '@castaminofen/ui';

export function ConfirmDialog({
  open,
  title,
  description,
  confirmLabel,
  cancelLabel,
  busy,
  tone = 'danger',
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  description: string;
  confirmLabel: string;
  cancelLabel: string;
  busy?: boolean;
  tone?: 'neutral' | 'danger';
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={open}
      title={title}
      description={description}
      onClose={onClose}
      tone={tone}
      footer={
        <>
          <button type="button" className="ui-button ui-button--secondary ui-button--md" onClick={onClose} disabled={busy}>{cancelLabel}</button>
          <button type="button" className={`ui-button ui-button--md ${tone === 'danger' ? 'ui-button--danger' : 'ui-button--primary'}`} onClick={onConfirm} disabled={busy}>
            {busy ? '…' : confirmLabel}
          </button>
        </>
      }
    />
  );
}
