import React, { useMemo, useState } from 'react';
import {
  Box,
  Button,
  Checkbox,
  FormControlLabel,
  InputAdornment,
  Popover,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TablePagination,
  TableRow,
  TableSortLabel,
  TextField,
  Typography,
  useTheme,
} from '@mui/material';
import { Columns3, Download, FileSpreadsheet, Search } from 'lucide-react';
import { GlassCard } from './GlassCard';
import { EmptyReason, EmptyState } from './EmptyState';
import { TableSkeleton } from './LoadingState';
import { IllustrationKey } from './Illustration';
import { useAppStore } from '../store/useAppStore';

export interface DataColumn<T> {
  id: string;
  label: string;
  align?: 'left' | 'right' | 'center';
  minWidth?: number;
  sortable?: boolean;
  sortValue?: (row: T) => string | number;
  exportValue?: (row: T) => string | number;
  visibleDefault?: boolean;
  wrap?: boolean;
  stickyRight?: boolean;
  render: (row: T) => React.ReactNode;
}

interface DataTableProps<T> {
  rows: T[];
  columns: DataColumn<T>[];
  getRowId: (row: T) => string;
  loading?: boolean;
  isError?: boolean;
  onRetry?: () => void;
  searchPlaceholder?: string;
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  searchInputRef?: React.Ref<HTMLInputElement>;
  searchKeys?: (row: T) => string;
  filters?: React.ReactNode;
  selectable?: boolean;
  selectedIds?: string[];
  onSelectionChange?: (ids: string[]) => void;
  isRowSelectable?: (row: T) => boolean;
  bulkActions?: (selectedIds: string[]) => React.ReactNode;
  onRowClick?: (row: T) => void;
  exportTitle?: string;
  exportFileName?: string;
  onExportExcel?: () => void;
  onExportCsv?: () => void;
  emptyTitle?: string;
  emptyDescription?: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  emptyIllustration?: IllustrationKey;
  hasActiveFilter?: boolean;
  onResetFilters?: () => void;
  defaultPageSize?: number;
}

function downloadBlob(content: string, mime: string, filename: string) {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function DataTable<T>({
  rows,
  columns,
  getRowId,
  loading = false,
  isError = false,
  onRetry,
  searchPlaceholder = 'Search records...',
  searchValue,
  onSearchChange,
  searchInputRef,
  searchKeys,
  filters,
  selectable = false,
  selectedIds = [],
  onSelectionChange,
  isRowSelectable,
  bulkActions,
  onRowClick,
  exportTitle = 'Export',
  exportFileName = 'mobileshop-export',
  onExportExcel,
  onExportCsv,
  emptyTitle = 'No records found',
  emptyDescription = 'Records added here will appear in this table.',
  emptyActionLabel,
  onEmptyAction,
  emptyIllustration = 'empty',
  hasActiveFilter = false,
  onResetFilters,
  defaultPageSize = 25,
}: DataTableProps<T>) {
  const theme = useTheme();
  const isLight = theme.palette.mode === 'light';
  const stickyCellBg = isLight ? 'rgba(255, 255, 255, 0.97)' : 'rgba(17, 24, 39, 0.97)';
  const stickyHeadBg = isLight ? '#F8FAFC' : '#1E293B';
  const density = useAppStore((s) => s.preferences.tableDensity);
  const [internalSearch, setInternalSearch] = useState('');
  const query = searchValue !== undefined ? searchValue : internalSearch;
  const setQuery = (v: string) => {
    setPage(0);
    if (onSearchChange) onSearchChange(v);
    else setInternalSearch(v);
  };

  const [sortId, setSortId] = useState<string>('');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(defaultPageSize);
  const [colAnchor, setColAnchor] = useState<HTMLElement | null>(null);
  const [visibleCols, setVisibleCols] = useState<Record<string, boolean>>(() => {
    const map: Record<string, boolean> = {};
    columns.forEach((c) => {
      map[c.id] = c.visibleDefault !== false;
    });
    return map;
  });

  const activeColumns = useMemo(
    () => columns.filter((c) => visibleCols[c.id] !== false),
    [columns, visibleCols]
  );

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q || onSearchChange || !searchKeys) return rows;
    return rows.filter((r) => searchKeys(r).toLowerCase().includes(q));
  }, [rows, query, onSearchChange, searchKeys]);

  const sortedRows = useMemo(() => {
    if (!sortId) return filteredRows;
    const col = columns.find((c) => c.id === sortId);
    if (!col?.sortValue) return filteredRows;
    const getter = col.sortValue;
    return [...filteredRows].sort((a, b) => {
      const av = getter(a);
      const bv = getter(b);
      if (typeof av === 'number' && typeof bv === 'number') {
        return sortDir === 'asc' ? av - bv : bv - av;
      }
      return sortDir === 'asc'
        ? String(av).localeCompare(String(bv))
        : String(bv).localeCompare(String(av));
    });
  }, [filteredRows, sortId, sortDir, columns]);

  const safePage = page * rowsPerPage >= sortedRows.length && page > 0 ? 0 : page;
  const pagedRows = useMemo(
    () => sortedRows.slice(safePage * rowsPerPage, safePage * rowsPerPage + rowsPerPage),
    [sortedRows, safePage, rowsPerPage]
  );

  const selectablePageIds = useMemo(
    () =>
      pagedRows
        .filter((r) => (isRowSelectable ? isRowSelectable(r) : true))
        .map((r) => getRowId(r)),
    [pagedRows, isRowSelectable, getRowId]
  );

  const allPageSelected =
    selectablePageIds.length > 0 && selectablePageIds.every((id) => selectedIds.includes(id));

  const toggleSort = (colId: string) => {
    if (sortId === colId) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortId(colId);
      setSortDir('asc');
    }
  };

  const handleBuiltInCsv = () => {
    if (onExportCsv) {
      onExportCsv();
      return;
    }
    const exportCols = activeColumns.filter((c) => c.exportValue);
    const esc = (v: string | number) => {
      const s = String(v ?? '');
      return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const header = exportCols.map((c) => esc(c.label)).join(',');
    const body = sortedRows.map((r) => exportCols.map((c) => esc(c.exportValue!(r))).join(','));
    downloadBlob(`\uFEFF${[header, ...body].join('\n')}`, 'text/csv;charset=utf-8;', `${exportFileName}.csv`);
  };

  const handleBuiltInExcel = () => {
    if (onExportExcel) {
      onExportExcel();
      return;
    }
    const exportCols = activeColumns.filter((c) => c.exportValue);
    const escHtml = (v: string | number) =>
      String(v ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
    const html = `<html><head><meta charset="utf-8" /><title>${escHtml(exportTitle)}</title></head><body><table><thead><tr>${exportCols
      .map((c) => `<th>${escHtml(c.label)}</th>`)
      .join('')}</tr></thead><tbody>${sortedRows
      .map((r) => `<tr>${exportCols.map((c) => `<td>${escHtml(c.exportValue!(r))}</td>`).join('')}</tr>`)
      .join('')}</tbody></table></body></html>`;
    downloadBlob(html, 'application/vnd.ms-excel;charset=utf-8;', `${exportFileName}.xls`);
  };

  const hasExportableColumns = Boolean(onExportCsv || onExportExcel || activeColumns.some((c) => c.exportValue));

  const emptyReason: EmptyReason = isError
    ? 'error'
    : query.trim()
      ? 'no-search'
      : hasActiveFilter
        ? 'no-date-range'
        : 'no-records';

  return (
    <GlassCard sx={{ width: '100%', minWidth: 0 }}>
      {/* Toolbar */}
      <Box sx={{ p: 2, borderBottom: '1px solid', borderColor: 'divider' }}>
        <Stack spacing={1.25}>
          <Stack
            direction={{ xs: 'column', md: 'row' }}
            justifyContent="space-between"
            alignItems={{ md: 'center' }}
            flexWrap="wrap"
            useFlexGap
            gap={1.25}
          >
            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ flex: '1 1 320px', minWidth: 0 }}>
              {(onSearchChange || searchKeys) && (
                <TextField
                  size="small"
                  inputRef={searchInputRef}
                  placeholder={searchPlaceholder}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  sx={{ minWidth: 210, maxWidth: 320, flex: '1 1 220px' }}
                  InputProps={{
                    startAdornment: (
                      <InputAdornment position="start">
                        <Search size={15} />
                      </InputAdornment>
                    ),
                  }}
                />
              )}
              {filters}
            </Stack>

            <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap sx={{ flexShrink: 0 }}>
              <Button
                size="small"
                variant="outlined"
                startIcon={<Columns3 size={14} />}
                onClick={(e) => setColAnchor(e.currentTarget)}
              >
                Columns
              </Button>

              {hasExportableColumns && sortedRows.length > 0 && (
                <>
                  <Button size="small" variant="outlined" startIcon={<FileSpreadsheet size={14} />} onClick={handleBuiltInExcel}>
                    Excel
                  </Button>
                  <Button size="small" variant="outlined" startIcon={<Download size={14} />} onClick={handleBuiltInCsv}>
                    CSV
                  </Button>
                </>
              )}
            </Stack>
          </Stack>

          {selectable && selectedIds.length > 0 && bulkActions && (
            <Stack
              direction="row"
              spacing={1.25}
              alignItems="center"
              flexWrap="wrap"
              useFlexGap
              sx={{
                px: 1.5,
                py: 0.75,
                borderRadius: 2,
                bgcolor: 'action.hover',
                border: '1px solid',
                borderColor: 'divider',
              }}
            >
              <Typography variant="caption" fontWeight={700} color="primary.main">
                {selectedIds.length} row{selectedIds.length === 1 ? '' : 's'} selected
              </Typography>
              {bulkActions(selectedIds)}
            </Stack>
          )}
        </Stack>
      </Box>

      <Popover
        open={Boolean(colAnchor)}
        anchorEl={colAnchor}
        onClose={() => setColAnchor(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
      >
        <Box sx={{ p: 1.75, minWidth: 200 }}>
          <Typography variant="caption" fontWeight={700} color="text.secondary" display="block" mb={0.75}>
            VISIBLE COLUMNS
          </Typography>
          <Stack>
            {columns.map((c) => (
              <FormControlLabel
                key={c.id}
                control={
                  <Checkbox
                    size="small"
                    checked={visibleCols[c.id] !== false}
                    onChange={(e) =>
                      setVisibleCols((prev) => ({ ...prev, [c.id]: e.target.checked }))
                    }
                  />
                }
                label={<Typography variant="body2">{c.label}</Typography>}
              />
            ))}
          </Stack>
        </Box>
      </Popover>

      {/* Body */}
      {loading ? (
        <TableSkeleton rows={6} />
      ) : isError ? (
        <EmptyState
          reason="error"
          title="Unable to load records"
          description="There was a problem loading data from your local service. Please try again."
          actionLabel={onRetry ? 'Retry' : undefined}
          onAction={onRetry}
        />
      ) : sortedRows.length === 0 ? (
        <EmptyState
          reason={emptyReason}
          illustration={emptyIllustration}
          title={
            emptyReason === 'no-search'
              ? `No results for "${query}"`
              : emptyReason === 'no-date-range'
                ? 'No records in selected filter'
                : emptyTitle
          }
          description={
            emptyReason === 'no-search'
              ? 'Try another keyword, mobile number, SKU, or clear your search.'
              : emptyReason === 'no-date-range'
                ? 'No entries match your active date or status filter.'
                : emptyDescription
          }
          actionLabel={
            emptyReason === 'no-search'
              ? 'Clear Search'
              : emptyReason === 'no-date-range' && onResetFilters
                ? 'Reset Filters'
                : emptyActionLabel
          }
          onAction={
            emptyReason === 'no-search'
              ? () => setQuery('')
              : emptyReason === 'no-date-range' && onResetFilters
                ? onResetFilters
                : onEmptyAction
          }
        />
      ) : (
        <>
          <TableContainer sx={{ width: '100%', overflowX: 'auto', maxHeight: 580 }}>
            <Table
              size={density === 'compact' ? 'small' : 'medium'}
              stickyHeader
              sx={{
                minWidth: '100%',
                width: 'max-content',
                '& .MuiTableCell-root': {
                  px: 1.5,
                  py: density === 'compact' ? 0.75 : 1.1,
                },
              }}
            >
              <TableHead>
                <TableRow>
                  {selectable && onSelectionChange && (
                    <TableCell padding="checkbox">
                      <Checkbox
                        size="small"
                        inputProps={{ 'aria-label': 'Select all rows' }}
                        checked={allPageSelected}
                        onChange={(e) => {
                          if (e.target.checked) {
                            onSelectionChange(Array.from(new Set([...selectedIds, ...selectablePageIds])));
                          } else {
                            onSelectionChange(selectedIds.filter((id) => !selectablePageIds.includes(id)));
                          }
                        }}
                      />
                    </TableCell>
                  )}
                  {activeColumns.map((col) => {
                    const isSticky = col.stickyRight ?? col.id === 'actions';
                    return (
                      <TableCell
                        key={col.id}
                        align={col.align || 'left'}
                        sx={{
                          minWidth: col.minWidth,
                          whiteSpace: 'nowrap',
                          ...(isSticky
                            ? {
                                position: 'sticky',
                                right: 0,
                                zIndex: 4,
                                backgroundColor: stickyHeadBg,
                                boxShadow: '-6px 0 12px -6px rgba(15, 23, 42, 0.16)',
                              }
                            : {}),
                        }}
                      >
                        {col.sortable && col.sortValue ? (
                          <TableSortLabel
                            active={sortId === col.id}
                            direction={sortId === col.id ? sortDir : 'asc'}
                            onClick={() => toggleSort(col.id)}
                          >
                            {col.label}
                          </TableSortLabel>
                        ) : (
                          col.label
                        )}
                      </TableCell>
                    );
                  })}
                </TableRow>
              </TableHead>
              <TableBody>
                {pagedRows.map((row) => {
                  const id = getRowId(row);
                  const isSelected = selectedIds.includes(id);
                  const rowCanSelect = isRowSelectable ? isRowSelectable(row) : true;
                  return (
                    <TableRow
                      key={id}
                      hover
                      selected={isSelected}
                      onClick={onRowClick ? () => onRowClick(row) : undefined}
                      sx={{ cursor: onRowClick ? 'pointer' : 'default' }}
                    >
                      {selectable && onSelectionChange && (
                        <TableCell padding="checkbox" onClick={(e) => e.stopPropagation()}>
                          <Checkbox
                            size="small"
                            inputProps={{ 'aria-label': `Select row ${id}` }}
                            disabled={!rowCanSelect}
                            checked={isSelected}
                            onChange={(e) => {
                              if (e.target.checked) onSelectionChange([...selectedIds, id]);
                              else onSelectionChange(selectedIds.filter((x) => x !== id));
                            }}
                          />
                        </TableCell>
                      )}
                      {activeColumns.map((col) => {
                        const isSticky = col.stickyRight ?? col.id === 'actions';
                        return (
                          <TableCell
                            key={col.id}
                            align={col.align || 'left'}
                            sx={{
                              whiteSpace: col.wrap ? 'normal' : 'nowrap',
                              ...(isSticky
                                ? {
                                    position: 'sticky',
                                    right: 0,
                                    zIndex: 2,
                                    backgroundColor: stickyCellBg,
                                    boxShadow: '-6px 0 12px -6px rgba(15, 23, 42, 0.14)',
                                  }
                                : {}),
                            }}
                          >
                            {col.render(row)}
                          </TableCell>
                        );
                      })}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </TableContainer>
          <TablePagination
            component="div"
            count={sortedRows.length}
            page={safePage}
            rowsPerPage={rowsPerPage}
            rowsPerPageOptions={[10, 25, 50, 100]}
            onPageChange={(_, next) => setPage(next)}
            onRowsPerPageChange={(e) => {
              setRowsPerPage(parseInt(e.target.value, 10) || 25);
              setPage(0);
            }}
          />
        </>
      )}
    </GlassCard>
  );
}
