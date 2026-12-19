import { useRef, useState } from 'react';
import { QRCodeCanvas } from 'qrcode.react';
import { Copy, Download, Link2, ShieldCheck } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Dashboard } from './types';
export function Invite({ data }: { data: Dashboard }) {
  const qr = useRef<HTMLCanvasElement>(null);
  const [message, setMessage] = useState('');
  const { joinCode, businessName } = data.tenant;
  async function copy(value: string, label: string) {
    try {
      await navigator.clipboard.writeText(value);
      setMessage(label + ' copied.');
    } catch {
      setMessage('Select the text above and copy it manually.');
    }
  }
  function download() {
    if (!qr.current) return;
    const link = document.createElement('a');
    link.href = qr.current.toDataURL();
    link.download = joinCode + '.png';
    link.click();
  }
  return (
    <div className="v-invite">
      <section className="v-card">
        <h2>Customer invitation</h2>
        <p>
          Send this link to a customer or ask them to scan your QR code. They
          can sign in or create an account to request a connection.
        </p>
        <h3>Vendor code</h3>
        <div className="v-copy">
          <code>{joinCode}</code>
          <button
            aria-label="Copy vendor code"
            onClick={() => copy(joinCode, 'Code')}
          >
            <Copy size={18} />
          </button>
        </div>
        <h3>Invitation link</h3>
        <div className="v-copy">
          <span>{data.inviteUrl}</span>
          <button
            aria-label="Copy invitation link"
            onClick={() => copy(data.inviteUrl, 'Link')}
          >
            <Link2 size={18} />
          </button>
        </div>
        <span role="status" className="text-primary">
          {message}
        </span>
        <div className="v-note flex gap-3">
          <ShieldCheck size={22} className="shrink-0" />
          This reusable link creates a pending request. Customers need approval
          before they can join.
        </div>
      </section>
      <section className="v-card text-center">
        <h2>{businessName}</h2>
        <p>Scan to request a connection</p>
        <QRCodeCanvas
          ref={qr}
          value={data.inviteUrl}
          size={600}
          marginSize={4}
          fgColor="#053e37"
          level="M"
          style={{
            width: 'min(100%, 264px)',
            height: 'auto',
            margin: '8px auto',
          }}
        />
        <Button variant="outline" onClick={download}>
          <Download size={16} />
          Download QR code
        </Button>
      </section>
    </div>
  );
}
