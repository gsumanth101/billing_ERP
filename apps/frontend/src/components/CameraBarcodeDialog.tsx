import React, { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  FormControlLabel,
  MenuItem,
  Stack,
  Switch,
  TextField,
  Typography,
} from '@mui/material';
import { Camera, RefreshCw, ScanBarcode, VideoOff } from 'lucide-react';
import { BrowserCodeReader, BrowserMultiFormatReader, IScannerControls } from '@zxing/browser';

interface CameraBarcodeDialogProps {
  open: boolean;
  onClose: () => void;
  onDetect: (code: string) => void;
  defaultContinuous?: boolean;
  title?: string;
}

function playBeep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
    // Audio playback optional
  }
}

export const CameraBarcodeDialog: React.FC<CameraBarcodeDialogProps> = ({
  open,
  onClose,
  onDetect,
  defaultContinuous = false,
  title = 'Camera Barcode & QR Scanner',
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const controlsRef = useRef<IScannerControls | null>(null);
  const lastCodeRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const onDetectRef = useRef(onDetect);
  const onCloseRef = useRef(onClose);
  onDetectRef.current = onDetect;
  onCloseRef.current = onClose;

  const [devices, setDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [continuous, setContinuous] = useState(defaultContinuous);
  const [cameraError, setCameraError] = useState('');
  const [cameraActive, setCameraActive] = useState(false);
  const [recentScans, setRecentScans] = useState<string[]>([]);
  const [manualCode, setManualCode] = useState('');
  const [restartToken, setRestartToken] = useState(0);

  const continuousRef = useRef(continuous);
  continuousRef.current = continuous;

  useEffect(() => {
    if (open) {
      setContinuous(defaultContinuous);
      setCameraError('');
      setRecentScans([]);
      lastCodeRef.current = { code: '', at: 0 };
    }
  }, [open, defaultContinuous]);

  useEffect(() => {
    if (!open) return;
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
        setCameraError('Camera access is not available in this environment. Connect a webcam or use your USB/Bluetooth barcode scanner device.');
        return;
      }

      try {
        const list = await BrowserCodeReader.listVideoInputDevices();
        if (cancelled) return;
        setDevices(list);

        if (list.length === 0) {
          setCameraError('No camera detected on this PC. Connect a webcam or use a USB barcode scanner device.');
          return;
        }

        const chosenId = selectedDeviceId && list.some((d) => d.deviceId === selectedDeviceId)
          ? selectedDeviceId
          : list[0].deviceId;
        if (!selectedDeviceId) setSelectedDeviceId(chosenId);

        const reader = new BrowserMultiFormatReader();
        if (!videoRef.current) return;

        const controls = await reader.decodeFromVideoDevice(
          chosenId,
          videoRef.current,
          (result, _err) => {
            if (!result || cancelled) return;
            const text = result.getText().trim();
            if (!text) return;

            const now = Date.now();
            if (lastCodeRef.current.code === text && now - lastCodeRef.current.at < 1500) {
              return;
            }
            lastCodeRef.current = { code: text, at: now };
            playBeep();
            setRecentScans((prev) => [text, ...prev].slice(0, 8));
            onDetectRef.current(text);

            if (!continuousRef.current) {
              stopStream();
              onCloseRef.current();
            }
          }
        );

        if (cancelled) {
          controls.stop();
          return;
        }
        controlsRef.current = controls;
        setCameraActive(true);
      } catch (err: any) {
        if (cancelled) return;
        const msg = err?.message || '';
        if (msg.toLowerCase().includes('permission') || msg.toLowerCase().includes('denied') || err?.name === 'NotAllowedError') {
          setCameraError('Camera permission was blocked. Allow camera access in Windows Privacy Settings → Camera, or use your USB barcode reader.');
        } else {
          setCameraError(msg || 'Could not start camera video feed. Ensure no other app is using the camera.');
        }
      }
    };

    const timer = setTimeout(() => {
      void startCamera();
    }, 120);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      stopStream();
    };
  }, [open, selectedDeviceId, restartToken]);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = manualCode.trim();
    if (!clean) return;
    playBeep();
    setRecentScans((prev) => [clean, ...prev].slice(0, 8));
    onDetect(clean);
    setManualCode('');
    if (!continuous) onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} maxWidth="sm" fullWidth>
      <DialogTitle>
        <Stack direction="row" justifyContent="space-between" alignItems="center" flexWrap="wrap" gap={1}>
          <Stack direction="row" spacing={1} alignItems="center">
            <Camera size={18} />
            <span>{title}</span>
          </Stack>
          <Chip
            size="small"
            color={cameraActive ? 'success' : 'default'}
            label={cameraActive ? 'Camera Live' : 'Standby'}
            variant="outlined"
          />
        </Stack>
      </DialogTitle>
      <DialogContent dividers>
        <Stack spacing={2}>
          <Stack direction={{ xs: 'column', sm: 'row' }} justifyContent="space-between" alignItems={{ sm: 'center' }} gap={1.5}>
            {devices.length > 0 && (
              <TextField
                select
                size="small"
                label="Camera Source"
                value={selectedDeviceId}
                onChange={(e) => setSelectedDeviceId(e.target.value)}
                sx={{ minWidth: 230, flex: 1 }}
              >
                {devices.map((d, idx) => (
                  <MenuItem key={d.deviceId || idx} value={d.deviceId}>
                    {d.label || `Camera ${idx + 1}`}
                  </MenuItem>
                ))}
              </TextField>
            )}
            <FormControlLabel
              control={<Switch checked={continuous} onChange={(e) => setContinuous(e.target.checked)} />}
              label="Continuous Multi-Scan"
            />
            <Button
              size="small"
              variant="outlined"
              startIcon={<RefreshCw size={14} />}
              onClick={() => setRestartToken((t) => t + 1)}
            >
              Retry
            </Button>
          </Stack>

          <Box
            sx={{
              position: 'relative',
              width: '100%',
              height: 290,
              borderRadius: 2.5,
              overflow: 'hidden',
              bgcolor: '#0B1120',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '1px solid',
              borderColor: 'divider',
            }}
          >
            {cameraError ? (
              <Stack spacing={1.25} alignItems="center" textAlign="center" p={3} color="#CBD5E1">
                <VideoOff size={34} />
                <Typography variant="subtitle2" color="#F8FAFC">
                  Camera Unavailable
                </Typography>
                <Typography variant="caption" color="#94A3B8" maxWidth={380}>
                  {cameraError}
                </Typography>
              </Stack>
            ) : (
              <>
                <video
                  ref={videoRef}
                  muted
                  playsInline
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
                <Box
                  sx={{
                    position: 'absolute',
                    width: '68%',
                    height: 118,
                    border: '2px solid',
                    borderColor: 'primary.light',
                    borderRadius: 2,
                    boxShadow: '0 0 0 9999px rgba(2, 6, 23, 0.38)',
                    pointerEvents: 'none',
                  }}
                />
                <Typography
                  variant="caption"
                  sx={{
                    position: 'absolute',
                    bottom: 10,
                    px: 1.25,
                    py: 0.35,
                    borderRadius: 99,
                    bgcolor: 'rgba(15,23,42,0.78)',
                    color: '#E2E8F0',
                  }}
                >
                  Hold barcode or QR code steadily inside the frame
                </Typography>
              </>
            )}
          </Box>

          <Box component="form" onSubmit={handleManualSubmit} sx={{ display: 'flex', gap: 1 }}>
            <TextField
              size="small"
              fullWidth
              label="Manual / USB Barcode Fallback"
              placeholder="Scan with handheld device or enter barcode / IMEI..."
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
            />
            <Button type="submit" variant="outlined" startIcon={<ScanBarcode size={15} />}>
              Submit
            </Button>
          </Box>

          {recentScans.length > 0 && (
            <Alert severity="success" sx={{ py: 0.5 }}>
              <Stack direction="row" spacing={0.75} alignItems="center" flexWrap="wrap" useFlexGap>
                <Typography variant="caption" fontWeight={700}>
                  Recent Scans:
                </Typography>
                {recentScans.map((code, i) => (
                  <Chip key={`${code}-${i}`} size="small" label={code} color="success" variant="outlined" />
                ))}
              </Stack>
            </Alert>
          )}
        </Stack>
      </DialogContent>
      <DialogActions>
        <Button onClick={onClose} variant="contained">
          Done
        </Button>
      </DialogActions>
    </Dialog>
  );
};
