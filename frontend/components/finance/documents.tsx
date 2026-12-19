'use client';
import { useState } from 'react';
import { Download, Share2 } from 'lucide-react';
import { feedback } from '@/lib/request';
export function Documents({
  api,
  type,
  id = '',
  range = '',
}: {
  api: string;
  type: string;
  id?: string;
  range?: string;
}) {
  const [busy, set] = useState(false),
    [error, fail] = useState('');
  async function get(share: boolean) {
    set(true);
    fail('');
    try {
      const res = await fetch(
        '/api/' +
          api +
          '/document?type=' +
          type +
          (id ? '&id=' + id : '') +
          range,
      );
      if (
        !res.ok ||
        !res.headers.get('content-type')?.includes('application/pdf')
      )
        throw Error(
          'PDF unavailable. Refresh your session or check server Chrome.',
        );
      const file = new File(
        [await res.blob()],
        type + (id ? '-' + id.slice(0, 8) : '') + '.pdf',
        { type: 'application/pdf' },
      );
      if (share && navigator.canShare?.({ files: [file] }))
        await navigator.share({ files: [file], title: type });
      else {
        const a = document.createElement('a');
        a.download = file.name;
        a.href = URL.createObjectURL(file);
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30000);
        if (share)
          fail(
            'File sharing unavailable here. Attach the downloaded PDF to a message.',
          );
      }
    } catch (e) {
      if (!(e instanceof Error && e.name === 'AbortError')) fail(feedback(e));
    } finally {
      set(false);
    }
  }
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        className="flex items-center gap-1"
        disabled={busy}
        onClick={() => get(false)}
        aria-label={'Download ' + type}
      >
        <Download size={15} />
        {busy ? 'Preparing…' : 'PDF'}
      </button>
      <button
        disabled={busy}
        onClick={() => get(true)}
        aria-label={'Share ' + type}
      >
        <Share2 size={16} />
      </button>
      {error && <small>{error}</small>}
    </div>
  );
}
