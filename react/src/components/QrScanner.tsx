import { useEffect, useRef, useState } from 'react';

// Camera QR scanner. Uses the browser's BarcodeDetector where it exists
// (Chrome/Edge on Android, desktop) and falls back to jsQR (iPhone Safari,
// Firefox). Calls onScan with the decoded text; the same text is ignored for
// `repeatMs` so one card held in front of the camera counts once.
interface Detector { detect(src: CanvasImageSource): Promise<{ rawValue: string }[]> }
type JsQr = (data: Uint8ClampedArray, w: number, h: number, o?: { inversionAttempts?: string }) => { data: string } | null;

export default function QrScanner({ onScan, paused, repeatMs = 4000 }: { onScan: (text: string) => void; paused?: boolean; repeatMs?: number }) {
  const video = useRef<HTMLVideoElement>(null);
  const [state, setState] = useState<'starting' | 'on' | 'denied' | 'none'>('starting');
  const onScanRef = useRef(onScan);
  const pausedRef = useRef(paused);
  useEffect(() => { onScanRef.current = onScan; pausedRef.current = paused; });

  useEffect(() => {
    let stream: MediaStream | null = null, timer = 0, stopped = false;
    const last = { text: '', at: 0 };
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    (async () => {
      if (!navigator.mediaDevices?.getUserMedia) { setState('none'); return; }
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 } }, audio: false });
      } catch (err) { setState((err as DOMException)?.name === 'NotAllowedError' ? 'denied' : 'none'); return; }
      if (stopped) { stream.getTracks().forEach(t => t.stop()); return; }
      const v = video.current!;
      v.srcObject = stream; v.setAttribute('playsinline', ''); v.muted = true;
      await v.play().catch(() => {});
      setState('on');
      const W = window as unknown as { BarcodeDetector?: new (o: { formats: string[] }) => Detector };
      let detector: Detector | null = null;
      try { if (W.BarcodeDetector) detector = new W.BarcodeDetector({ formats: ['qr_code'] }); } catch { detector = null; }
      let jsQR: JsQr | null = null;
      if (!detector) jsQR = (await import('jsqr')).default as unknown as JsQr;
      const tick = async () => {
        if (stopped) return;
        if (!pausedRef.current && v.readyState >= 2 && v.videoWidth) {
          let text = '';
          try {
            if (detector) text = (await detector.detect(v))[0]?.rawValue || '';
            else if (jsQR && ctx) {
              const scale = Math.min(1, 640 / v.videoWidth);
              canvas.width = Math.round(v.videoWidth * scale); canvas.height = Math.round(v.videoHeight * scale);
              ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
              text = jsQR(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height, { inversionAttempts: 'dontInvert' })?.data || '';
            }
          } catch { /* a frame that cannot be read is skipped */ }
          const now = Date.now();
          if (text && (text !== last.text || now - last.at > repeatMs)) { last.text = text; last.at = now; onScanRef.current(text); }
        }
        timer = window.setTimeout(tick, 220);
      };
      tick();
    })();
    return () => { stopped = true; clearTimeout(timer); stream?.getTracks().forEach(t => t.stop()); };
  }, [repeatMs]);

  return (
    <div className="qr-scanner">
      <video ref={video} aria-label="Camera view for scanning QR codes" />
      {state === 'on' && <div className="qr-frame" aria-hidden="true" />}
      {state !== 'on' && <div className="qr-msg">
        {state === 'starting' ? <><i className="fa-solid fa-spinner fa-spin" /> Starting camera…</>
          : state === 'denied' ? <>Camera permission was refused. Allow the camera for this site, or use the manual ID entry.</>
          : <>No camera available on this device. Use the manual ID entry.</>}
      </div>}
    </div>
  );
}
