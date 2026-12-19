'use client';
import { ScanQrCode } from 'lucide-react';
export function Scan({
  setCode,
  fail,
}: {
  setCode: (x: string) => void;
  fail: (x: string) => void;
}) {
  return (
    <label className="cursor-pointer flex items-center gap-2 text-sm font-semibold text-primary">
      <ScanQrCode size={17} /> Scan vendor QR from photo
      <input
        className="sr-only"
        type="file"
        accept="image/*"
        aria-label="Invitation QR image"
        onChange={async (e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (!f) return;
          try {
            if (f.size > 10000000) throw Error();
            const { default: decode } = await import('jsqr');
            const image = await createImageBitmap(f);
            const c = document.createElement('canvas'),
              scale = Math.min(1, 1600 / Math.max(image.width, image.height));
            c.width = image.width * scale;
            c.height = image.height * scale;
            const ctx = c.getContext('2d')!;
            ctx.drawImage(image, 0, 0, c.width, c.height);
            image.close();
            const result = decode(
              ctx.getImageData(0, 0, c.width, c.height).data,
              c.width,
              c.height,
            );
            if (!result) throw Error();
            const url = new URL(result.data, location.origin);
            const code = url.pathname.match(/^\/join\/([\w-]{4,32})\/?$/)?.[1];
            if (!code) throw Error();
            setCode(code);
            fail('');
          } catch {
            fail(
              'Could not read a vendor invitation. Try a clearer image or enter the code.',
            );
          }
        }}
      />
    </label>
  );
}
