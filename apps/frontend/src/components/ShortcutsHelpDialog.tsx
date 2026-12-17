import React from 'react';
import {
  Box,
  Button,
  Chip,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Grid2 as Grid,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableRow,
  Typography,
} from '@mui/material';
import { Keyboard } from 'lucide-react';

interface ShortcutGroup {
  title: string;
  items: Array<{ keys: string; description: string }>;
}

const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: 'Function Keys (Quick Navigation & Billing)',
    items: [
      { keys: 'F1', description: 'Open Help & Keyboard Shortcuts' },
      { keys: 'F2', description: 'New Sale (Open Billing / POS)' },
      { keys: 'F3', description: 'Search Products (POS or Products)' },
      { keys: 'F4', description: 'Customer Search (POS or Customers)' },
      { keys: 'F5', description: 'Refresh Current Screen Data' },
      { keys: 'F6', description: 'New Purchase / Purchases Screen' },
      { keys: 'F7', description: 'Mobile Servicing & Repairs' },
      { keys: 'F8', description: 'Payment Collection' },
      { keys: 'F9', description: 'Save / Complete Current Invoice' },
      { keys: 'F10', description: 'Print Latest / Current Invoice' },
      { keys: 'F11', description: 'Toggle Full Screen Window' },
      { keys: 'F12', description: 'Open Business Dashboard' },
    ],
  },
  {
    title: 'Control Shortcuts (Workflow & Records)',
    items: [
      { keys: 'Ctrl + N', description: 'Create New Record on Active Screen' },
      { keys: 'Ctrl + S', description: 'Save Active Form / Complete Sale' },
      { keys: 'Ctrl + P', description: 'Print Invoice / Current Document' },
      { keys: 'Ctrl + F', description: 'Focus Search Bar on Current Screen' },
      { keys: 'Ctrl + B', description: 'Open Billing / POS Screen' },
      { keys: 'Ctrl + H', description: 'Open Sales & Invoice History' },
      { keys: 'Ctrl + D', description: 'Open Dashboard' },
      { keys: 'Ctrl + K', description: 'Focus Global Topbar Search' },
      { keys: 'Esc', description: 'Close Active Dialog or Cancel' },
    ],
  },
];

interface ShortcutsHelpDialogProps {
  open: boolean;
  onClose: () => void;
}

export const ShortcutsHelpDialog: React.FC<ShortcutsHelpDialogProps> = ({ open, onClose }) => (
  <Dialog open={open} onClose={onClose} maxWidth="md" fullWidth>
    <DialogTitle>
      <Stack direction="row" spacing={1.25} alignItems="center">
        <Keyboard size={22} />
        <Typography variant="h6" fontWeight={700}>
          Keyboard Shortcuts Reference
        </Typography>
      </Stack>
    </DialogTitle>
    <DialogContent dividers>
      <Typography variant="body2" color="text.secondary" mb={2}>
        Navigate screens, search products or customers, and finish billing quickly without leaving the keyboard.
      </Typography>
      <Grid container spacing={2.5}>
        {SHORTCUT_GROUPS.map((group) => (
          <Grid size={{ xs: 12, md: 6 }} key={group.title}>
            <Paper variant="outlined" sx={{ p: 1.5, borderRadius: 2 }}>
              <Typography variant="subtitle2" fontWeight={700} mb={1} color="primary">
                {group.title}
              </Typography>
              <Table size="small">
                <TableBody>
                  {group.items.map((item) => (
                    <TableRow key={item.keys} sx={{ '&:last-child td': { borderBottom: 0 } }}>
                      <TableCell sx={{ pl: 0, py: 0.75, width: 110 }}>
                        <Chip
                          label={item.keys}
                          size="small"
                          variant="outlined"
                          sx={{ fontWeight: 700, fontFamily: 'monospace', fontSize: '0.75rem' }}
                        />
                      </TableCell>
                      <TableCell sx={{ py: 0.75, fontSize: '0.84rem' }}>{item.description}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Paper>
          </Grid>
        ))}
      </Grid>
      <Box mt={2}>
        <Typography variant="caption" color="text.secondary">
          Tip: Shortcuts do not interfere when typing normal text inside input boxes. Press F1 anytime to open this guide.
        </Typography>
      </Box>
    </DialogContent>
    <DialogActions>
      <Button variant="contained" onClick={onClose}>
        Got It (Esc)
      </Button>
    </DialogActions>
  </Dialog>
);
