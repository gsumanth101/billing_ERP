import { useMemo, useState } from 'react';

export function usePagination<T>(rows: T[], defaultRowsPerPage = 25) {
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(defaultRowsPerPage);

  const safePage = page * rowsPerPage >= rows.length && page > 0 ? 0 : page;

  const pagedRows = useMemo(
    () => rows.slice(safePage * rowsPerPage, safePage * rowsPerPage + rowsPerPage),
    [rows, safePage, rowsPerPage]
  );

  return {
    page: safePage,
    rowsPerPage,
    pagedRows,
    totalCount: rows.length,
    onPageChange: (_: unknown, nextPage: number) => setPage(nextPage),
    onRowsPerPageChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      setRowsPerPage(parseInt(e.target.value, 10) || 25);
      setPage(0);
    },
    resetPage: () => setPage(0),
  };
}
