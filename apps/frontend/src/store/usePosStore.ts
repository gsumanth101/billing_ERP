import { create } from 'zustand';

export interface PosCartItem {
  key: string;
  productId: string | null;
  name: string;
  sku?: string;
  hsnSacCode?: string | null;
  quantity: number;
  unitPrice: number;
  originalPrice: number;
  discountPercent: number;
  discountAmount: number;
  gstPercent: number;
  trackImei: boolean;
  serializedDeviceId?: string | null;
  imeiLabel?: string | null;
  maxStock: number;
}

interface PosState {
  items: PosCartItem[];
  customerId: string;
  customerName: string;
  customerMobile: string;
  customerEmail: string;
  isGst: boolean;
  supplyType: 'INTRA_STATE' | 'INTER_STATE' | 'NON_GST';
  taxMode: 'INCLUSIVE' | 'EXCLUSIVE';
  invoiceDiscountAmount: number;
  notes: string;
  addItem: (item: Omit<PosCartItem, 'key'>) => void;
  updateQty: (key: string, quantity: number) => void;
  updatePrice: (key: string, unitPrice: number) => void;
  updateDiscount: (key: string, discountAmount: number) => void;
  removeItem: (key: string) => void;
  removeItems: (keys: string[]) => void;
  setCustomer: (customerId: string, customerName: string, customerMobile?: string, customerEmail?: string) => void;
  setInlineCustomer: (name: string, mobile: string, email?: string) => void;
  setIsGst: (val: boolean) => void;
  setSupplyType: (val: 'INTRA_STATE' | 'INTER_STATE' | 'NON_GST') => void;
  setTaxMode: (val: 'INCLUSIVE' | 'EXCLUSIVE') => void;
  setInvoiceDiscountAmount: (val: number) => void;
  setNotes: (notes: string) => void;
  loadCartState: (payload: Partial<PosState>) => void;
  resetCart: (defaultWalkInId?: string) => void;
}

export const usePosStore = create<PosState>((set) => ({
  items: [],
  customerId: '',
  customerName: 'Walk-in Customer',
  customerMobile: '',
  customerEmail: '',
  isGst: true,
  supplyType: 'INTRA_STATE',
  taxMode: 'INCLUSIVE',
  invoiceDiscountAmount: 0,
  notes: '',

  addItem: (item) =>
    set((state) => {
      if (item.trackImei && item.serializedDeviceId) {
        const exists = state.items.some((i) => i.serializedDeviceId === item.serializedDeviceId);
        if (exists) return state;
        return {
          items: [...state.items, { ...item, key: `${item.productId}-${item.serializedDeviceId}`, quantity: 1 }],
        };
      }
      const existingIdx = state.items.findIndex((i) => i.productId === item.productId && !i.trackImei);
      if (existingIdx >= 0) {
        const copy = [...state.items];
        const nextQty = Math.min(copy[existingIdx].maxStock, copy[existingIdx].quantity + item.quantity);
        copy[existingIdx] = { ...copy[existingIdx], quantity: nextQty };
        return { items: copy };
      }
      return {
        items: [...state.items, { ...item, key: `${item.productId || 'custom'}-${Date.now()}-${Math.random()}` }],
      };
    }),

  updateQty: (key, quantity) =>
    set((state) => ({
      items: state.items.map((i) =>
        i.key === key ? { ...i, quantity: Math.max(1, Math.min(i.maxStock || 9999, quantity)) } : i
      ),
    })),

  updatePrice: (key, unitPrice) =>
    set((state) => ({
      items: state.items.map((i) => (i.key === key ? { ...i, unitPrice: Math.max(0, unitPrice) } : i)),
    })),

  updateDiscount: (key, discountAmount) =>
    set((state) => ({
      items: state.items.map((i) => (i.key === key ? { ...i, discountAmount: Math.max(0, discountAmount) } : i)),
    })),

  removeItem: (key) =>
    set((state) => ({
      items: state.items.filter((i) => i.key !== key),
    })),

  removeItems: (keys) =>
    set((state) => {
      const drop = new Set(keys);
      return { items: state.items.filter((i) => !drop.has(i.key)) };
    }),

  setCustomer: (customerId, customerName, customerMobile = '', customerEmail = '') =>
    set({ customerId, customerName, customerMobile, customerEmail }),
  setInlineCustomer: (customerName, customerMobile, customerEmail = '') =>
    set({ customerId: '', customerName, customerMobile, customerEmail }),
  setIsGst: (isGst) => set({ isGst }),
  setSupplyType: (supplyType) => set({ supplyType }),
  setTaxMode: (taxMode) => set({ taxMode }),
  setInvoiceDiscountAmount: (invoiceDiscountAmount) => set({ invoiceDiscountAmount: Math.max(0, invoiceDiscountAmount) }),
  setNotes: (notes) => set({ notes }),
  loadCartState: (payload) => set((state) => ({ ...state, ...payload })),
  resetCart: (defaultWalkInId) =>
    set({
      items: [],
      customerId: defaultWalkInId || '',
      customerName: 'Walk-in Customer',
      customerMobile: '',
      customerEmail: '',
      invoiceDiscountAmount: 0,
      notes: '',
    }),
}));
