-- Create InvoiceRevision table for full invoice edit history and audit notes
CREATE TABLE IF NOT EXISTS "InvoiceRevision" (
  "id" TEXT NOT NULL,
  "invoiceId" TEXT NOT NULL,
  "revisionNumber" INTEGER NOT NULL,
  "editNotes" TEXT NOT NULL,
  "editedById" TEXT,
  "previousSnapshot" JSONB NOT NULL,
  "newSnapshot" JSONB NOT NULL,
  "previousTotal" DECIMAL(12, 2) NOT NULL,
  "newTotal" DECIMAL(12, 2) NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

  CONSTRAINT "InvoiceRevision_pkey" PRIMARY KEY ("id"),
  CONSTRAINT "InvoiceRevision_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "Invoice"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  CONSTRAINT "InvoiceRevision_editedById_fkey" FOREIGN KEY ("editedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE
);

CREATE INDEX IF NOT EXISTS "InvoiceRevision_invoiceId_revisionNumber_idx"
  ON "InvoiceRevision"("invoiceId", "revisionNumber");
CREATE INDEX IF NOT EXISTS "InvoiceRevision_createdAt_idx"
  ON "InvoiceRevision"("createdAt");
