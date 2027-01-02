"use client";

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

export function ManageDialog({ button, title, children }: { button: string; title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useEffect(() => {
    if (open && dialog.current && !dialog.current.open) dialog.current.showModal();
  }, [open]);

  return <>
    <button className="account-button" type="button" onClick={() => setOpen(true)}>{button}</button>
    <dialog ref={dialog} className="manage-dialog" aria-labelledby={titleId} onClose={() => setOpen(false)}
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          event.preventDefault();
          dialog.current?.close();
        }
      }}>
      {open && <>
        <div className="manage-dialog-header">
          <h2 id={titleId}>{title}</h2>
          <button type="button" className="manage-dialog-close" onClick={() => dialog.current?.close()} aria-label="Close dialog">×</button>
        </div>
        {children}
      </>}
    </dialog>
  </>;
}
