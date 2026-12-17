import React, { useState } from 'react';
import {
  Box,
  Button,
  Chip,
  Grid2 as Grid,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { apiClient } from '../api/client';
import { GlassCard } from '../components/GlassCard';
import { useToast } from '../components/ToastProvider';

export const CategoriesPage: React.FC = () => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [brandName, setBrandName] = useState('');

  const { data: categories = [] } = useQuery({
    queryKey: ['categories'],
    queryFn: async () => (await apiClient.get('/categories')).data.data,
  });

  const { data: brands = [] } = useQuery({
    queryKey: ['brands'],
    queryFn: async () => (await apiClient.get('/brands')).data.data,
  });

  const addCatMutation = useMutation({
    mutationFn: async () => (await apiClient.post('/categories', { name: catName, description: catDesc })).data.data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['categories'] });
      setCatName('');
      setCatDesc('');
      showToast('Category created.', 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  const addBrandMutation = useMutation({
    mutationFn: async () => (await apiClient.post('/brands', { name: brandName })).data.data,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['brands'] });
      setBrandName('');
      showToast('Brand added.', 'success');
    },
    onError: (err: any) => showToast(err.message, 'error'),
  });

  return (
    <Stack spacing={2.5}>
      <Box>
        <Typography variant="h4">Categories & Brands</Typography>
        <Typography variant="body2" color="text.secondary">
          Organize mobile phones, spare parts, and accessories catalog
        </Typography>
      </Box>

      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, md: 7 }}>
          <GlassCard sx={{ p: 2.5 }}>
            <Typography variant="h6" mb={2}>Product Categories</Typography>
            <Stack direction="row" spacing={1.5} mb={2}>
              <TextField size="small" label="Category Name" value={catName} onChange={(e) => setCatName(e.target.value)} fullWidth />
              <TextField size="small" label="Description" value={catDesc} onChange={(e) => setCatDesc(e.target.value)} fullWidth />
              <Button variant="contained" startIcon={<Plus size={16} />} onClick={() => addCatMutation.mutate()} disabled={!catName.trim()}>
                Add
              </Button>
            </Stack>
            <Table size="small">
              <TableHead>
                <TableRow>
                  <TableCell>Name</TableCell>
                  <TableCell>Description</TableCell>
                  <TableCell align="right">Products</TableCell>
                </TableRow>
              </TableHead>
              <TableBody>
                {categories.map((c: any) => (
                  <TableRow key={c.id}>
                    <TableCell sx={{ fontWeight: 600 }}>{c.name}</TableCell>
                    <TableCell>{c.description || '-'}</TableCell>
                    <TableCell align="right"><Chip size="small" label={c._count?.products || 0} /></TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </GlassCard>
        </Grid>

        <Grid size={{ xs: 12, md: 5 }}>
          <GlassCard sx={{ p: 2.5 }}>
            <Typography variant="h6" mb={2}>Device & Accessory Brands</Typography>
            <Stack direction="row" spacing={1.5} mb={2}>
              <TextField size="small" label="Brand Name" value={brandName} onChange={(e) => setBrandName(e.target.value)} fullWidth />
              <Button variant="contained" startIcon={<Plus size={16} />} onClick={() => addBrandMutation.mutate()} disabled={!brandName.trim()}>
                Add
              </Button>
            </Stack>
            <Stack direction="row" flexWrap="wrap" gap={1}>
              {brands.map((b: any) => (
                <Chip key={b.id} label={b.name} variant="outlined" />
              ))}
            </Stack>
          </GlassCard>
        </Grid>
      </Grid>
    </Stack>
  );
};
