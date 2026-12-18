import { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader, IScannerControls } from '@zxing/browser';
import { BarcodeFormat, DecodeHintType } from '@zxing/library';

export function playScanBeep() {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180, ctx.currentTime);
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.11);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.12);
    setTimeout(() => {
      void ctx.close().catch(() => {});
    }, 200);
  } catch {
    // Optional sound cue
  }
}

const SUPPORTED_HINTS = new Map<DecodeHintType, unknown>([
  [
    DecodeHintType.POSSIBLE_FORMATS,
    [
      BarcodeFormat.EAN_13,
      BarcodeFormat.EAN_8,
      BarcodeFormat.UPC_A,
      BarcodeFormat.UPC_E,
      BarcodeFormat.CODE_128,
      BarcodeFormat.CODE_39,
      BarcodeFormat.ITF,
      BarcodeFormat.CODABAR,
      BarcodeFormat.QR_CODE,
      BarcodeFormat.DATA_MATRIX,
    ],
  ],
  [DecodeHintType.TRY_HARDER, true],
]);

interface UseCameraBarcodeOptions {
  enabled: boolean;
  deviceId?: string;
  cooldownMs?: number;
  playBeepOnDetect?: boolean;
  onDetect: (code: string) => void;
}

export function useCameraBarcode({
  enabled,
  deviceId = '',
  cooldownMs = 1500,
  playBeepOnDetect = true,
  onDetect,
}: UseCameraBarcodeOptions) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const lastScanRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const onDetectRef = useRef(onDetect);
  onDetectRef.current = onDetect;

  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [activeDeviceId, setActiveDeviceId] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [restartToken, setRestartToken] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setCameraActive(false);
      return;
    }

    let cancelled = false;

    const stopStream = () => {
      try {
        controlsRef.current?.stop();
      } catch {
        // Ignore cleanup errors
      }
      controlsRef.current = null;
      const vid = videoRef.current;
      if (vid && vid.srcObject instanceof MediaStream) {
        vid.srcObject.getTracks().forEach((t) => t.stop());
        vid.srcObject = null;
      }
      setCameraActive(false);
    };

    const startCamera = async () => {
      setCameraError('');
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          'Camera access is unavailable in this environment. Connect a webcam or use a USB/Bluetooth barcode device.'
        );
        return;
      }

      try {
        // Start stream directly with constraints first (no pre-enumeration race or state churn!)
        const videoEl = videoRef.current;
        if (!videoEl) return;

        const reader = new BrowserMultiFormatReader(SUPPORTED_HINTS, {
          delayBetweenScanAttempts: 120,
          delayBetweenScanSuccess: cooldownMs,
        });

        const constraints: MediaStreamConstraints = {
          audio: false,
          video: deviceId
            ? { deviceId: { exact: deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
            : { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        };

        const controls = await reader.decodeFromConstraints(constraints, videoEl, (result) => {
          if (!result || cancelled) return;
          const text = result.getText().trim();
          if (!text) return;

          const now = Date.now();
          if (lastScanRef.current.code === text && now - lastScanRef.current.at < cooldownMs) {
            return;
          }
          lastScanRef.current = { code: text, at: now };
          if (playBeepOnDetect) playScanBeep();
          onDetectRef.current(text);
        });

        if (cancelled) {
          controls.stop();
          return;
        }

        controlsRef.current = controls;
        await videoEl.play().catch(() => {});
        setCameraActive(true);

        // Refresh full labeled device list after camera permission is live without restarting the stream
        try {
          const mediaList = await navigator.mediaDevices.enumerateDevices();
          if (!cancelled) {
            const cams = mediaList.filter((d) => d.kind === 'videoinput');
            setDevices(cams);
            const activeTrack = (videoEl.srcObject as MediaStream | null)?.getVideoTracks?.()[0];
            const activeSettings = activeTrack?.getSettings?.();
            if (activeSettings?.deviceId) {
              setActiveDeviceId(activeSettings.deviceId);
            } else if (!deviceId && cams[0]?.deviceId) {
              setActiveDeviceId(cams[0].deviceId);
            }
          }
        } catch {
          // Device enumeration optional
        }
      } catch (err: any) {
        if (cancelled) return;
        const msg = err?.message || '';
        const name = err?.name || '';
        if (
          name === 'NotAllowedError' ||
          msg.toLowerCase().includes('permission') ||
          msg.toLowerCase().includes('denied')
        ) {
          setCameraError(
            'Camera permission was blocked. Allow Camera access in Windows Privacy Settings → Camera, or use your USB barcode scanner.'
          );
        } else if (name === 'NotFoundError' || msg.toLowerCase().includes('not found')) {
          setCameraError('No webcam/camera detected on this PC. Plug in a camera or use a USB barcode scanner.');
        } else {
          setCameraError(
            msg || 'Could not start camera video feed. Close any other app using the camera and retry.'
          );
        }
      }
    };

    const timer = setTimeout(() => {
      void startCamera();
    }, 80);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      stopStream();
    };
  }, [enabled, deviceId, restartToken, cooldownMs, playBeepOnDetect]);

  return {
    videoRef,
    devices,
    activeDeviceId: deviceId || activeDeviceId,
    cameraActive,
    cameraError,
    restart: () => setRestartToken((t) => t + 1),
    resetCooldown: () => {
      lastScanRef.current = { code: '', at: 0 };
    },
  };
}
