import { useState, type ReactNode } from 'react'
import { Dialog } from 'radix-ui'
import { X } from 'lucide-react'

export function Modal({
  title,
  description,
  eyebrow,
  children,
  onClose,
  busy = false,
  className = '',
}: {
  title: string
  description: string
  eyebrow?: string
  children: ReactNode
  onClose: () => void
  busy?: boolean
  className?: string
}) {
  const [opener] = useState(() => document.activeElement as HTMLElement | null)
  return (
    <Dialog.Root
      open
      onOpenChange={(open) => {
        if (!open && !busy) onClose()
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="modal-overlay" />
        <Dialog.Content
          className={`dialog ${className}`}
          onEscapeKeyDown={(event) => {
            if (busy) event.preventDefault()
          }}
          onInteractOutside={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => {
            event.preventDefault()
            if (opener?.isConnected) opener.focus()
          }}
        >
          <div className="dialog-header">
            <div>
              {eyebrow && <div className="eyebrow">{eyebrow}</div>}
              <Dialog.Title>{title}</Dialog.Title>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                className="icon-button"
                disabled={busy}
                aria-label="Close dialog"
              >
                <X size={20} />
              </button>
            </Dialog.Close>
          </div>
          <Dialog.Description className="dialog-description">{description}</Dialog.Description>
          {children}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  )
}
