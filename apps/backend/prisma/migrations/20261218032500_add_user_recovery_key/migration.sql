-- Add nullable offline recovery key hash for user password recovery
ALTER TABLE "User" ADD COLUMN IF NOT EXISTS "recoveryKeyHash" TEXT;
