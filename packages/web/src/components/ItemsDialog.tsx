import { useEffect, useRef } from 'react';
import { longDay, safeUrl } from '../format.ts';
import { useApp } from '../state.tsx';
import { Icon } from './Icon.tsx';

export function ItemsDialog() {
  const { dialog, closeDialog, today } = useApp();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (dialog && !ref.current?.open) ref.current?.showModal();
    if (!dialog) ref.current?.close();
  }, [dialog]);

  const notes = dialog?.rows.some((r) => r.note);
  return (
    <dialog ref={ref} onClose={closeDialog} aria-labelledby="items-title">
      {dialog && (
        <>
          <header>
            <h2 id="items-title">{dialog.title}</h2>
            <button type="button" className="button icon-only" aria-label="Close" onClick={closeDialog}>
              <Icon name="close" />
            </button>
          </header>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  <th>Key</th><th>Summary</th><th>Type</th><th>Assignee</th><th>Started</th><th>Finished</th><th>Days</th>
                  {notes && <th>Detail</th>}
                </tr>
              </thead>
              <tbody>
                {dialog.rows.slice(0, 500).map(({ item, note }) => (
                  <tr key={item.raw.key}>
                    <td>
                      {safeUrl(item.raw.url) ? <a href={item.raw.url} target="_blank" rel="noreferrer">{item.raw.key}</a> : item.raw.key}
                    </td>
                    <td>{item.raw.summary}</td>
                    <td>{item.raw.type}</td>
                    <td>{item.raw.assignee}</td>
                    <td>{item.start === null ? '' : longDay(item.start)}</td>
                    <td>{item.end === null ? '' : longDay(item.end)}</td>
                    <td className="number">{item.start === null ? '' : (item.end ?? today) - item.start + 1}</td>
                    {notes && <td>{note}</td>}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {dialog.rows.length > 500 && <p className="hint">Showing the first 500 of {dialog.rows.length}.</p>}
        </>
      )}
    </dialog>
  );
}
