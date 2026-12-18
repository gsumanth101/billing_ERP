import React, { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { ThemeProvider } from '@mui/material';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { DEFAULT_INVOICE_TEMPLATE_CONFIG } from '@mobileshop/shared';
import { buildAppTheme } from '../theme/theme';
import { LoginPage } from '../pages/LoginPage';
import { SetupWizardPage } from '../pages/SetupWizardPage';
import { EmptyState } from '../components/EmptyState';
import { NumberField } from '../components/NumberField';
import { InvoiceDesigner } from '../components/InvoiceDesigner';
import { ImeiManagerDialog } from '../components/ImeiManagerDialog';
import { ShortcutsHelpDialog } from '../components/ShortcutsHelpDialog';
import { AppErrorBoundary } from '../components/AppErrorBoundary';
import { Illustration } from '../components/Illustration';
import { StatCard } from '../components/StatCard';
import { DataTable, DataColumn } from '../components/DataTable';
import { CommandPalette } from '../components/CommandPalette';
import { CameraBarcodeDialog } from '../components/CameraBarcodeDialog';
import { InvoiceEditDialog } from '../components/InvoiceEditDialog';
import { PosPage } from '../pages/PosPage';
import { ToastProvider } from '../components/ToastProvider';
import { usePosStore } from '../store/usePosStore';
import { ShoppingCart } from 'lucide-react';

function renderWithProviders(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <ThemeProvider theme={buildAppTheme('light')}>
      <QueryClientProvider client={qc}>{ui}</QueryClientProvider>
    </ThemeProvider>
  );
}

describe('MobileShop ERP Frontend Components', () => {
  it('renders LoginPage with username, password, and sign-in button', () => {
    renderWithProviders(<LoginPage shopName="Apex Mobiles" />);
    expect(screen.getByText('Apex Mobiles')).toBeInTheDocument();
    expect(screen.getByLabelText(/Username/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/^Password/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Sign In/i })).toBeInTheDocument();
  });

  it('navigates across steps in SetupWizardPage', () => {
    renderWithProviders(<SetupWizardPage onCompleted={vi.fn()} />);
    expect(screen.getByText('Welcome to MobileShop ERP')).toBeInTheDocument();
    expect(screen.getByLabelText(/Shop \/ Business Name/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Next/i }));
    expect(screen.getByText(/Enable GST Calculations/i)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Next/i }));
    expect(screen.getByLabelText(/Admin Username/i)).toBeInTheDocument();
  });

  it('renders EmptyState and triggers action callback', () => {
    const onAction = vi.fn();
    renderWithProviders(
      <EmptyState
        title="No Devices Found"
        description="Add a serialized mobile phone to start tracking IMEIs."
        actionLabel="Add Device"
        onAction={onAction}
      />
    );
    expect(screen.getByText('No Devices Found')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Add Device/i }));
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it('NumberField does not append digits after leading 0', () => {
    const Wrapper = () => {
      const [val, setVal] = useState(0);
      return <NumberField label="Cost" value={val} onValueChange={setVal} />;
    };
    renderWithProviders(<Wrapper />);
    const input = screen.getByLabelText('Cost') as HTMLInputElement;
    expect(input.value).toBe('');

    fireEvent.change(input, { target: { value: '0500' } });
    expect(input.value).toBe('500');
  });

  it('renders InvoiceDesigner with live preview', () => {
    renderWithProviders(
      <InvoiceDesigner
        value={DEFAULT_INVOICE_TEMPLATE_CONFIG}
        onChange={vi.fn()}
        onSave={vi.fn()}
      />
    );
    expect(screen.getByText('Design Your Invoice')).toBeInTheDocument();
    expect(screen.getByText('INV-2026-0042')).toBeInTheDocument();
  });

  it('renders ImeiManagerDialog with bulk add tab and camera scan support', () => {
    renderWithProviders(
      <ImeiManagerDialog
        open
        product={{ id: 'p1', name: 'iPhone 16', sku: 'IPH16' }}
        onClose={vi.fn()}
      />
    );
    expect(screen.getByText(/IMEI \/ Serial Bulk Manager/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /Bulk Add IMEIs/i }));
    expect(screen.getByLabelText(/IMEI \/ Serial Numbers/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Scan IMEIs with Camera/i })).toBeInTheDocument();
  });

  it('renders ShortcutsHelpDialog with key bindings and closes on button click', () => {
    const onClose = vi.fn();
    renderWithProviders(<ShortcutsHelpDialog open onClose={onClose} />);
    expect(screen.getByText('Keyboard Shortcuts Reference')).toBeInTheDocument();
    expect(screen.getByText('F2')).toBeInTheDocument();
    expect(screen.getByText('Ctrl + K')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Got It/i }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('AppErrorBoundary catches render crash and shows recovery UI instead of blank page', () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    const Crashy = () => {
      throw new Error('Test render failure');
    };
    renderWithProviders(
      <AppErrorBoundary>
        <Crashy />
      </AppErrorBoundary>
    );
    expect(screen.getByText('Screen Recovery Required')).toBeInTheDocument();
    expect(screen.getByText('Test render failure')).toBeInTheDocument();
    spy.mockRestore();
  });

  it('renders bundled unDraw Illustration asset', () => {
    renderWithProviders(<Illustration name="dashboard" />);
    const img = screen.getByRole('img', { name: /Business analytics dashboard illustration/i }) as HTMLImageElement;
    expect(img).toBeInTheDocument();
    expect(img.getAttribute('src')).toBeTruthy();
  });

  it('renders StatCard with value, trend badge, and click handler', () => {
    const onClick = vi.fn();
    renderWithProviders(
      <StatCard
        label="Today's Sales"
        value="₹24,500"
        icon={<ShoppingCart size={18} />}
        color="#4f46e5"
        trendPercent={12.5}
        subtitle="vs yesterday"
        onClick={onClick}
      />
    );
    expect(screen.getByText("Today's Sales")).toBeInTheDocument();
    expect(screen.getByText('₹24,500')).toBeInTheDocument();
    expect(screen.getByText('+12.5%')).toBeInTheDocument();
    fireEvent.click(screen.getByText("Today's Sales"));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('supports search, sorting, and empty state in DataTable', () => {
    interface SampleRow {
      id: string;
      name: string;
      price: number;
    }
    const cols: DataColumn<SampleRow>[] = [
      { id: 'name', label: 'Product', sortable: true, sortValue: (r) => r.name, render: (r) => r.name },
      { id: 'price', label: 'Price', sortable: true, sortValue: (r) => r.price, render: (r) => `₹${r.price}` },
    ];
    const rows: SampleRow[] = [
      { id: '1', name: 'Galaxy S25', price: 79999 },
      { id: '2', name: 'iPhone 16', price: 89999 },
    ];

    renderWithProviders(
      <DataTable
        rows={rows}
        columns={cols}
        getRowId={(r) => r.id}
        searchPlaceholder="Search sample..."
        searchKeys={(r) => r.name}
        emptyTitle="Nothing found"
      />
    );
    expect(screen.getByText('Galaxy S25')).toBeInTheDocument();
    expect(screen.getByText('iPhone 16')).toBeInTheDocument();

    const searchInput = screen.getByPlaceholderText('Search sample...');
    fireEvent.change(searchInput, { target: { value: 'Galaxy' } });
    expect(screen.getByText('Galaxy S25')).toBeInTheDocument();
    expect(screen.queryByText('iPhone 16')).not.toBeInTheDocument();

    fireEvent.change(searchInput, { target: { value: 'DoesNotExist' } });
    expect(screen.getByText(/No results for "DoesNotExist"/i)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Clear Search/i }));
    expect(screen.getByText('iPhone 16')).toBeInTheDocument();
  });

  it('supports row selection checkboxes, bulkActions, and sticky actions in DataTable', () => {
    interface Row {
      id: string;
      name: string;
    }
    const onDeleteBulk = vi.fn();
    const onDeleteRow = vi.fn();
    const cols: DataColumn<Row>[] = [
      { id: 'name', label: 'Item', render: (r) => r.name },
      {
        id: 'actions',
        label: 'Actions',
        stickyRight: true,
        render: (r) => (
          <button type="button" onClick={() => onDeleteRow(r.id)}>
            Delete {r.name}
          </button>
        ),
      },
    ];
    const rows: Row[] = [
      { id: 'r1', name: 'INV-001' },
      { id: 'r2', name: 'INV-002' },
    ];
    const TestHarness = () => {
      const [selected, setSelected] = React.useState<string[]>([]);
      return (
        <DataTable
          rows={rows}
          columns={cols}
          getRowId={(r) => r.id}
          selectable
          selectedIds={selected}
          onSelectionChange={setSelected}
          bulkActions={(ids) => (
            <button type="button" onClick={() => onDeleteBulk(ids)}>
              Delete Selected ({ids.length})
            </button>
          )}
        />
      );
    };

    renderWithProviders(<TestHarness />);
    fireEvent.click(screen.getByLabelText('Select row r1'));
    expect(screen.getByText('1 row selected')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Delete Selected \(1\)/i }));
    expect(onDeleteBulk).toHaveBeenCalledWith(['r1']);
    fireEvent.click(screen.getByRole('button', { name: 'Delete INV-002' }));
    expect(onDeleteRow).toHaveBeenCalledWith('r2');
  });

  it('renders CommandPalette quick actions and navigates on click', () => {
    const onClose = vi.fn();
    const onNavigate = vi.fn();
    renderWithProviders(<CommandPalette open onClose={onClose} onNavigate={onNavigate} />);
    expect(screen.getByText('QUICK ACTIONS')).toBeInTheDocument();
    fireEvent.click(screen.getByText('New Sale / POS Billing'));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onNavigate).toHaveBeenCalledWith('pos');
  });

  it('opens Forgot Password & Offline Recovery dialog from LoginPage', () => {
    renderWithProviders(<LoginPage shopName="Apex Mobiles" />);
    fireEvent.click(screen.getByRole('button', { name: /Forgot username or password\?/i }));
    expect(screen.getByText(/Forgot Username or Password — Offline Recovery/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Find My Username/i })).toBeInTheDocument();
    expect(screen.getByLabelText(/Recovery Key or Emergency Code/i)).toBeInTheDocument();
  });

  it('switches to Create Account (Sign Up) tab on LoginPage', () => {
    renderWithProviders(<LoginPage shopName="Apex Mobiles" />);
    fireEvent.click(screen.getByRole('tab', { name: /Create Account \(Sign Up\)/i }));
    expect(screen.getByLabelText(/Full Name/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Create Account/i })).toBeInTheDocument();
  });

  it('renders CameraBarcodeDialog and accepts barcode device/manual fallback submissions', () => {
    const onDetect = vi.fn();
    const onClose = vi.fn();
    renderWithProviders(<CameraBarcodeDialog open onClose={onClose} onDetect={onDetect} />);
    expect(screen.getByText('Camera Barcode & QR Scanner')).toBeInTheDocument();
    const fallback = screen.getByLabelText(/Manual \/ USB Barcode Fallback/i);
    fireEvent.change(fallback, { target: { value: '8901234567890' } });
    fireEvent.click(screen.getByRole('button', { name: /Submit/i }));
    expect(onDetect).toHaveBeenCalledWith('8901234567890');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('supports Full Billing Screen toggle, Background Camera toggle, checkbox bulk removal, and Clear All in PosPage', () => {
    usePosStore.getState().resetCart();
    usePosStore.getState().addItem({
      productId: 'p1',
      name: 'Test Power Bank',
      sku: 'PB-10K',
      quantity: 2,
      unitPrice: 1200,
      originalPrice: 1200,
      discountPercent: 0,
      discountAmount: 0,
      gstPercent: 18,
      trackImei: false,
      maxStock: 10,
    });
    usePosStore.getState().addItem({
      productId: 'p2',
      name: 'USB-C Cable',
      sku: 'CBL-1M',
      quantity: 1,
      unitPrice: 299,
      originalPrice: 299,
      discountPercent: 0,
      discountAmount: 0,
      gstPercent: 18,
      trackImei: false,
      maxStock: 20,
    });

    renderWithProviders(
      <ToastProvider>
        <PosPage />
      </ToastProvider>
    );

    expect(screen.getByRole('button', { name: /Background Camera: OFF/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Full Billing Screen/i })).toBeInTheDocument();
    expect(screen.getByText('Test Power Bank')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Full Billing Screen/i }));
    expect(screen.getByPlaceholderText(/Manual Product Entry/i)).toBeInTheDocument();

    // Select 1 item via checkbox and click Remove Selected
    fireEvent.click(screen.getByLabelText('Select Test Power Bank'));
    fireEvent.click(screen.getByRole('button', { name: /Remove Selected \(1\)/i }));
    expect(usePosStore.getState().items).toHaveLength(1);
    expect(screen.queryByText('Test Power Bank')).not.toBeInTheDocument();
    expect(screen.getByText('USB-C Cable')).toBeInTheDocument();

    // Clear All remaining items
    fireEvent.click(screen.getByRole('button', { name: /Clear All/i }));
    expect(usePosStore.getState().items).toHaveLength(0);
    expect(screen.getByText(/Full Billing Screen Ready/i)).toBeInTheDocument();
  });

  it('renders InvoiceEditDialog with prior revision history and requires edit notes before saving', () => {
    const sampleInv = {
      id: 'inv-1',
      invoiceNumber: 'INV-2026-0099',
      invoiceType: 'SALE',
      customerId: 'cust-1',
      customer: { id: 'cust-1', name: 'Rohan', mobile: '9988776655' },
      isGst: true,
      supplyType: 'INTRA_STATE',
      taxMode: 'INCLUSIVE',
      invoiceDiscountAmount: 0,
      paidAmount: 500,
      notes: 'Original note',
      items: [
        {
          id: 'item-1',
          productId: 'p1',
          itemName: 'Fast Charger',
          quantity: 1,
          unitPrice: 1000,
          discountAmount: 0,
          gstPercent: 18,
          serializedDeviceId: null,
          imeiSnapshot: null,
        },
      ],
      revisions: [
        {
          id: 'rev-1',
          revisionNumber: 1,
          editNotes: 'Initial price adjustment agreed',
          previousTotal: 1100,
          newTotal: 1000,
          createdAt: '2026-12-18T10:00:00Z',
          editedBy: { fullName: 'Store Admin', username: 'admin' },
        },
      ],
    };

    renderWithProviders(
      <ToastProvider>
        <InvoiceEditDialog open invoice={sampleInv} onClose={() => {}} onSaved={() => {}} />
      </ToastProvider>
    );

    expect(screen.getByText(/Edit Invoice — INV-2026-0099/i)).toBeInTheDocument();
    expect(screen.getByText(/Previous Revision History \(1\)/i)).toBeInTheDocument();
    expect(screen.getByText('Initial price adjustment agreed')).toBeInTheDocument();

    const saveBtn = screen.getByRole('button', { name: /Save Edit & Record History/i });
    expect(saveBtn).toBeDisabled();

    const notesInput = screen.getByLabelText(/Edit Reason \/ History Notes/i);
    fireEvent.change(notesInput, { target: { value: 'Customer requested updated invoice notes' } });
    expect(saveBtn).not.toBeDisabled();
  });
});
