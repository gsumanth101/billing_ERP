export type TaxMode = 'EXCLUSIVE' | 'INCLUSIVE';
export type SupplyType = 'INTRA_STATE' | 'INTER_STATE' | 'NON_GST';

export interface LineItemInput {
  quantity: number;
  unitPrice: number;
  discountPercent?: number;
  discountAmount?: number;
  gstPercent: number;
  taxMode: TaxMode;
}

export interface LineItemCalculated {
  quantity: number;
  unitPrice: number;
  grossAmount: number;
  discountAmount: number;
  taxableValue: number;
  gstPercent: number;
  cgstPercent: number;
  sgstPercent: number;
  igstPercent: number;
  cgstAmount: number;
  sgstAmount: number;
  igstAmount: number;
  taxAmount: number;
  lineTotal: number;
}

export interface InvoiceCalculationInput {
  items: LineItemInput[];
  supplyType: SupplyType;
  invoiceDiscountAmount?: number;
  invoiceDiscountPercent?: number;
  roundToNearestRupee?: boolean;
}

export interface InvoiceCalculationResult {
  items: LineItemCalculated[];
  subtotal: number;
  itemDiscountTotal: number;
  invoiceDiscountAmount: number;
  totalDiscount: number;
  taxableTotal: number;
  cgstTotal: number;
  sgstTotal: number;
  igstTotal: number;
  taxTotal: number;
  preRoundTotal: number;
  roundOff: number;
  grandTotal: number;
}

export function round2(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function calculateLineItem(
  item: LineItemInput,
  supplyType: SupplyType,
  additionalDiscountShare = 0
): LineItemCalculated {
  const qty = Math.max(0, item.quantity);
  const price = Math.max(0, item.unitPrice);
  const effectiveGst = supplyType === 'NON_GST' ? 0 : Math.max(0, item.gstPercent);

  const grossAmount = round2(qty * price);
  let itemDiscount = 0;
  if (item.discountAmount && item.discountAmount > 0) {
    itemDiscount = Math.min(grossAmount, round2(item.discountAmount));
  } else if (item.discountPercent && item.discountPercent > 0) {
    itemDiscount = Math.min(grossAmount, round2((grossAmount * item.discountPercent) / 100));
  }

  const netBeforeInvoiceDiscount = Math.max(0, round2(grossAmount - itemDiscount));
  const netAfterAllDiscount = Math.max(0, round2(netBeforeInvoiceDiscount - additionalDiscountShare));

  let taxableValue = 0;
  let taxAmount = 0;
  let lineTotal = 0;

  if (effectiveGst === 0) {
    taxableValue = netAfterAllDiscount;
    taxAmount = 0;
    lineTotal = netAfterAllDiscount;
  } else if (item.taxMode === 'INCLUSIVE') {
    taxableValue = round2(netAfterAllDiscount / (1 + effectiveGst / 100));
    taxAmount = round2(netAfterAllDiscount - taxableValue);
    lineTotal = netAfterAllDiscount;
  } else {
    taxableValue = netAfterAllDiscount;
    taxAmount = round2((taxableValue * effectiveGst) / 100);
    lineTotal = round2(taxableValue + taxAmount);
  }

  let cgstPercent = 0;
  let sgstPercent = 0;
  let igstPercent = 0;
  let cgstAmount = 0;
  let sgstAmount = 0;
  let igstAmount = 0;

  if (effectiveGst > 0) {
    if (supplyType === 'INTER_STATE') {
      igstPercent = effectiveGst;
      igstAmount = taxAmount;
    } else {
      cgstPercent = round2(effectiveGst / 2);
      sgstPercent = round2(effectiveGst / 2);
      cgstAmount = round2(taxAmount / 2);
      // Ensure cgst + sgst exactly equals taxAmount to prevent 0.01 rounding drift
      sgstAmount = round2(taxAmount - cgstAmount);
    }
  }

  return {
    quantity: qty,
    unitPrice: price,
    grossAmount,
    discountAmount: itemDiscount,
    taxableValue,
    gstPercent: effectiveGst,
    cgstPercent,
    sgstPercent,
    igstPercent,
    cgstAmount,
    sgstAmount,
    igstAmount,
    taxAmount,
    lineTotal,
  };
}

export function calculateInvoiceTotals(input: InvoiceCalculationInput): InvoiceCalculationResult {
  const initialItems = input.items.map((item) => calculateLineItem(item, input.supplyType, 0));
  const subtotal = round2(initialItems.reduce((sum, i) => sum + i.grossAmount, 0));
  const itemDiscountTotal = round2(initialItems.reduce((sum, i) => sum + i.discountAmount, 0));
  const netAfterItemDiscounts = round2(
    initialItems.reduce((sum, i) => sum + Math.max(0, i.grossAmount - i.discountAmount), 0)
  );

  let invoiceDiscountAmount = 0;
  if (input.invoiceDiscountAmount && input.invoiceDiscountAmount > 0) {
    invoiceDiscountAmount = Math.min(netAfterItemDiscounts, round2(input.invoiceDiscountAmount));
  } else if (input.invoiceDiscountPercent && input.invoiceDiscountPercent > 0) {
    invoiceDiscountAmount = Math.min(
      netAfterItemDiscounts,
      round2((netAfterItemDiscounts * input.invoiceDiscountPercent) / 100)
    );
  }

  // Distribute invoice-level discount proportionally across lines so GST is calculated accurately per HSN/rate
  let distributedSoFar = 0;
  const finalItems = input.items.map((item, idx) => {
    const lineNet = Math.max(0, initialItems[idx].grossAmount - initialItems[idx].discountAmount);
    let share = 0;
    if (invoiceDiscountAmount > 0 && netAfterItemDiscounts > 0) {
      if (idx === input.items.length - 1) {
        share = round2(invoiceDiscountAmount - distributedSoFar);
      } else {
        share = round2((lineNet / netAfterItemDiscounts) * invoiceDiscountAmount);
        distributedSoFar = round2(distributedSoFar + share);
      }
    }
    return calculateLineItem(item, input.supplyType, share);
  });

  const taxableTotal = round2(finalItems.reduce((sum, i) => sum + i.taxableValue, 0));
  const cgstTotal = round2(finalItems.reduce((sum, i) => sum + i.cgstAmount, 0));
  const sgstTotal = round2(finalItems.reduce((sum, i) => sum + i.sgstAmount, 0));
  const igstTotal = round2(finalItems.reduce((sum, i) => sum + i.igstAmount, 0));
  const taxTotal = round2(cgstTotal + sgstTotal + igstTotal);
  const preRoundTotal = round2(taxableTotal + taxTotal);

  const shouldRound = input.roundToNearestRupee ?? true;
  const grandTotal = shouldRound ? Math.round(preRoundTotal) : preRoundTotal;
  const roundOff = round2(grandTotal - preRoundTotal);

  return {
    items: finalItems,
    subtotal,
    itemDiscountTotal,
    invoiceDiscountAmount,
    totalDiscount: round2(itemDiscountTotal + invoiceDiscountAmount),
    taxableTotal,
    cgstTotal,
    sgstTotal,
    igstTotal,
    taxTotal,
    preRoundTotal,
    roundOff,
    grandTotal,
  };
}
