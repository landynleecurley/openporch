'use client';

import { useState } from 'react';
import { Download, File as FileIcon, Maximize2, X } from 'lucide-react';
import { extension, parseTable, previewKind } from '@/lib/files';
import { fileSize } from '@/lib/text';
import type { AttachmentRow } from '@/lib/types';
import { OfficePreview } from './OfficePreview';

function Note({ children }: { children: React.ReactNode }) {
  return (
    <div className="shown shown-none">
      <FileIcon size={22} aria-hidden />
      <span>{children}</span>
    </div>
  );
}

const cannot = (name: string) => `${extension(name).toUpperCase() || 'File'}: download it to open`;

/** `still` is the thumbnail: it never scrolls. */
function Preview({ file, onFail, still = false }: {
  file: AttachmentRow; onFail: (failed: boolean) => void; still?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const fail = () => setFailed(true);
  const url = `/attachments/${file.id}`;
  if (failed) return <Note>{cannot(file.name)}</Note>;

  switch (previewKind(file.type, file.name)) {
    case 'image':
      return (
        // Private and signed-in only, so not through the image optimizer.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt={file.name} loading="lazy" onError={fail} className="shown shown-image"
          // It can fail before React is listening.
          ref={(img) => { if (img?.complete && img.naturalWidth === 0 && img.currentSrc) fail(); }} />
      );
    case 'pdf':
      return <iframe src={`${url}#view=FitH&toolbar=0&navpanes=0${still ? '&scrollbar=0' : ''}`} title={file.name} scrolling={still ? 'no' : undefined} loading="lazy" className="shown" />;
    case 'video':
      return <video src={url} controls playsInline preload="metadata" onError={fail} className="shown shown-video" aria-label={file.name} />;
    case 'audio':
      return <div className="shown shown-none"><audio src={url} controls preload="metadata" onError={fail} aria-label={file.name} /></div>;
    case 'table': {
      const [head, ...rows] = parseTable(file.start ?? '');
      if (!head) return <Note>This file is empty</Note>;
      return (
        <div className="shown shown-table" tabIndex={0} role="region" aria-label={`Start of ${file.name}`}>
          <table>
            <thead><tr>{head.map((c, i) => <th key={i} scope="col">{c}</th>)}</tr></thead>
            <tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}</tbody>
          </table>
        </div>
      );
    }
    case 'text':
      if (!file.start) return <Note>This file is empty</Note>;
      return <pre className="shown shown-text" tabIndex={0} role="region" aria-label={`Start of ${file.name}`}>{file.start}</pre>;
    case 'office':
      return <OfficePreview file={file} still={still} onFail={onFail} fallback={(problem) => <Note>{problem}. Download it to open.</Note>} />;
    default:
      return <Note>{cannot(file.name)}</Note>;
  }
}

/** `inBody` files already show inside the email, so their card only says so. */
export function Attachment({ file, inBody }: { file: AttachmentRow; inBody: boolean }) {
  const [open, setOpen] = useState(false);
  /** An office file that turned out to be damaged or locked. */
  const [broken, setBroken] = useState(false);
  const kind = previewKind(file.type, file.name);
  const canOpen = file.saved && kind !== 'none' && kind !== 'audio';
  const about = `${kind === 'office' && !broken ? 'Simplified preview, ' : ''}${fileSize(file.size)}`;
  const download = (
    <a href={`/attachments/${file.id}?download`} className="icon" aria-label={`Download ${file.name}`} title="Download">
      <Download size={17} aria-hidden />
    </a>
  );

  return (
    <li>
      {!file.saved ? <Note>Too big to save here. It is in your backup mailbox.</Note>
        : inBody ? <Note>Shown in the email above</Note>
          : !canOpen || kind === 'video' ? <Preview file={file} onFail={setBroken} />
            : (
              <div className="thumb">
                <div inert><Preview file={file} onFail={setBroken} still /></div>
                {/* The button below does the same for keyboards and screen readers. */}
                {!broken && <button type="button" tabIndex={-1} aria-hidden title="Open large" onClick={() => setOpen(true)} />}
              </div>
            )}
      <div className="file-bar">
        <div className="file-name">
          <span title={file.name}>{file.name}</span>
          {file.saved && <small>{inBody ? fileSize(file.size) : about}</small>}
        </div>
        {canOpen && !broken && (
          <button type="button" className="icon" aria-label={`Open ${file.name} large`} title="Open large" onClick={() => setOpen(true)}>
            <Maximize2 size={16} aria-hidden />
          </button>
        )}
        {file.saved && download}
      </div>
      {open && (
        <dialog
          className="large"
          aria-label={file.name}
          ref={(d) => { if (d && !d.open) d.showModal(); }}
          onClose={() => setOpen(false)}
          onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}
        >
          <div className="file-bar">
            <div className="file-name">
              <span title={file.name}>{file.name}</span>
              <small>{about}</small>
            </div>
            {download}
            <button type="button" className="icon" aria-label="Close" title="Close" onClick={() => setOpen(false)}>
              <X size={19} aria-hidden />
            </button>
          </div>
          <Preview file={file} onFail={setBroken} />
        </dialog>
      )}
    </li>
  );
}
