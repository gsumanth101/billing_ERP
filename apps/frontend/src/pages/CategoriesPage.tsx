import React, { useState } from 'react';
import { Button, Chip, Grid2 as Grid, Stack, TextField, Typography } from '@mui/material';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { apiClient } from '../api/client';
import { GlassCard } from '../components/GlassCard';
import { useToast } from '../components/ToastProvider';
import { PageHeader } from '../components/PageHeader';
import { DataColumn, DataTable } from '../components/DataTable';
import { EmptyState } from '../components/EmptyState';

export const CategoriesPage: React.FC = () => {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [brandName, setBrandName] = useState('');

  const { data: categories = [], isLoading, isError, refetch } = useQuery({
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

  const catCols: DataColumn<any>[] = [
    {
      id: 'name',
      label: 'Category Name',
      sortable: true,
      sortValue: (c) => c.name,
      exportValue: (c) => c.name,
      render: (c) => <Typography variant="body2" fontWeight={600}>{c.name}</Typography>,
    },
    {
      id: 'description',
      label: 'Description',
      exportValue: (c) => c.description || '',
      render: (c) => c.description || '-',
    },
    {
      id: 'products',
      label: 'Products',
      align: 'right',
      sortable: true,
      sortValue: (c) => Number(c._count?.products || 0),
      exportValue: (c) => Number(c._count?.products || 0),
      render: (c) => <Chip size="small" label={c._count?.products || 0} />,
    },
  ];

  return (
    <Stack spacing={2.5}>
      <PageHeader
        title="Categories & Brands"
        subtitle="Organize smartphones, spare parts, chargers, and accessory brands cleanly"
      />

      <Grid container spacing={2.5}>
        <Grid size={{ xs: 12, md: 7 }}>
          <Stack spacing={2}>
            <GlassCard sx={{ p: 2.25 }}>
              <Typography variant="subtitle1" fontWeight={700} mb={1.5}>Add Product Category</Typography>
              <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1.25}>
                <TextField size="small" label="Category Name" value={catName} onChange={(e) => setCatName(e.target.value)} fullWidth />
                <TextField size="small" label="Description" value={catDesc} onChange={(e) => setCatDesc(e.target.value)} fullWidth />
                <Button variant="contained" startIcon={<Plus size={16} />} onClick={() => addCatMutation.mutate()} disabled={!catName.trim()}>
                  Add
                </Button>
              </Stack>
            </GlassCard>

            <DataTable
              rows={categories}
              columns={catCols}
              getRowId={(c) => c.id}
              loading={isLoading}
              isError={isError}
              onRetry={() => refetch()}
              searchKeys={(c) => `${c.name} ${c.description || ''}`}
              searchPlaceholder="Search categories..."
              exportTitle="Categories"
              exportFileName="mobileshop-categories"
              emptyIllustration="products"
              emptyTitle="No categories created yet"
              emptyDescription="Create categories like Smartphones, Chargers, or Screen Guards."
            />
          </Stack>
        </Grid>

        <Grid size={{ xs: 12, md: 5 }}>
          <GlassCard sx={{ p: 2.5 }}>
            <Typography variant="subtitle1" fontWeight={700} mb={1.5}>Device &amp; Accessory Brands</Typography>
            <Stack direction="row" spacing={1.25} mb={2}>
              <TextField size="small" label="Brand Name" value={brandName} onChange={(e) => setBrandName(e.target.value)} fullWidth />
              <Button variant="contained" startIcon={<Plus size={16} />} onClick={() => addBrandMutation.mutate()} disabled={!brandName.trim()}>
                Add
              </Button>
            </Stack>
            {brands.length === 0 ? (
              <EmptyState
                illustration="products"
                title="No brands added yet"
                description="Add mobile and accessory brands like Apple, Samsung, OnePlus, or Anker."
                compact
              />
            ) : (
              <Stack direction="row" flexWrap="wrap" gap={1}>
                {brands.map((b: any) => (
                  <Chip key={b.id} label={b.name} variant="outlined" />
                ))}
              </Stack>
            )}
          </GlassCard>
        </Grid>
      </Grid>
    </Stack>
  );
};
