import type { ReactNode } from "react";
import { Button, CloseIcon } from "../atoms";

export function ModalDialog({
  title,
  onClose,
  closeDisabled = false,
  children,
}: {
  title: string;
  onClose: () => void;
  closeDisabled?: boolean;
  children: ReactNode;
}): ReactNode {
  return (
    <div
      className="modalBackdrop"
      role="presentation"
      onClick={() => {
        if (!closeDisabled) onClose();
      }}
    >
      <section
        className="modalCard"
        role="dialog"
        aria-modal="true"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="modalHeader">
          <h2>{title}</h2>
          <Button
            className="modalCloseButton"
            aria-label="Close"
            onClick={onClose}
            disabled={closeDisabled}
          >
            <CloseIcon />
          </Button>
        </div>
        {children}
      </section>
    </div>
  );
}
