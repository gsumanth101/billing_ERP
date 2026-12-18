import React, { useEffect, useState } from 'react';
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
import { playScanBeep, useCameraBarcode } from '../utils/cameraScanner';

interface CameraBarcodeDialogProps {
  open: boolean;
  onClose: () => void;
  onDetect: (code: string) => void;
  defaultContinuous?: boolean;
  title?: string;
}

export const CameraBarcodeDialog: React.FC<CameraBarcodeDialogProps> = ({
  open,
  onClose,
  onDetect,
  defaultContinuous = false,
  title = 'Camera Barcode & QR Scanner',
}) => {
  const [selectedDeviceId, setSelectedDeviceId] = useState('');
  const [continuous, setContinuous] = useState(defaultContinuous);
  const [recentScans, setRecentScans] = useState<string[]>([]);
  const [manualCode, setManualCode] = useState('');

  useEffect(() => {
    if (open) {
      setContinuous(defaultContinuous);
      setRecentScans([]);
    }
  }, [open, defaultContinuous]);

  const { videoRef, devices, activeDeviceId, cameraActive, cameraError, restart } = useCameraBarcode({
    enabled: open,
    deviceId: selectedDeviceId,
    onDetect: (code) => {
      setRecentScans((prev) => [code, ...prev].slice(0, 8));
      onDetect(code);
      if (!continuous) {
        onClose();
      }
    },
  });

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = manualCode.trim();
    if (!clean) return;
    playScanBeep();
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
            label={cameraActive ? 'Camera Live' : 'Initializing...'}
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
                value={activeDeviceId}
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
              onClick={restart}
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
                  autoPlay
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
