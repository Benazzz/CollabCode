import { useState } from 'react'
import { AlertDialog } from 'radix-ui'
import { X } from 'lucide-react'
import { ErrorNotice } from '@/components/ui/feedback'

export function ConfirmDialog({
  title,
  description,
  label,
  onConfirm,
  onClose,
}: {
  title: string
  description: string
  label: string
  onConfirm: () => Promise<unknown>
  onClose: () => void
}) {
  const [opener] = useState(() => document.activeElement as HTMLElement | null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)
  return (
    <AlertDialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
    >
      <AlertDialog.Portal>
        <AlertDialog.Overlay className="modal-overlay confirmation-overlay" />
        <AlertDialog.Content
          className="dialog confirmation-dialog"
          onEscapeKeyDown={(event) => {
            if (busy) event.preventDefault()
          }}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            if (opener?.isConnected) opener.focus()
          }}
        >
          <div className="dialog-header">
            <AlertDialog.Title>{title}</AlertDialog.Title>
            <button
              className="icon-button"
              aria-label="Close confirmation"
              disabled={busy}
              onClick={onClose}
            >
              <X size={20} />
            </button>
          </div>
          <AlertDialog.Description className="dialog-description">
            {description}
          </AlertDialog.Description>
          <ErrorNotice error={error} />
          <div className="form-actions">
            <AlertDialog.Cancel asChild>
              <button className="button secondary" disabled={busy}>
                Cancel
              </button>
            </AlertDialog.Cancel>
            <button
              className="button danger"
              disabled={busy}
              onClick={async () => {
                setBusy(true)
                try {
                  await onConfirm()
                  onClose()
                } catch (e) {
                  setError(e)
                } finally {
                  setBusy(false)
                }
              }}
            >
              {busy ? 'Working…' : label}
            </button>
          </div>
        </AlertDialog.Content>
      </AlertDialog.Portal>
    </AlertDialog.Root>
  )
}
