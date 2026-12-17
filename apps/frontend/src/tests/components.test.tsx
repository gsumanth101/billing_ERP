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
    expect(screen.getByLabelText(/Password/i)).toBeInTheDocument();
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

  it('renders ImeiManagerDialog with bulk add tab', () => {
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
});
