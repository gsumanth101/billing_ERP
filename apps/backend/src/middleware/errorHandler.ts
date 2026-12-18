import { Request, Response, NextFunction } from 'express';
import { Prisma } from '@prisma/client';
import { ZodError } from 'zod';
import { prisma } from '../db/prisma';

export class AppError extends Error {
  public readonly statusCode: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(message: string, statusCode = 400, code = 'BAD_REQUEST', details?: unknown) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

const FIELD_LABELS: Record<string, string> = {
  shopName: 'Shop Name',
  adminFullName: 'Admin Full Name',
  adminUsername: 'Admin Username',
  adminPassword: 'Password',
  currentPassword: 'Current Password',
  newPassword: 'New Password',
  recoveryCode: 'Recovery Code',
  fullName: 'Full Name',
  username: 'Username',
  mobile: 'Mobile Number',
  altMobile: 'Alternate Mobile',
  phone: 'Phone Number',
  email: 'Email Address',
  gstin: 'GSTIN',
  hsnCode: 'HSN Code',
  purchasePrice: 'Purchase Price',
  sellingPrice: 'Selling Price',
  minSellingPrice: 'Min Selling Price',
  discountPercent: 'Discount %',
  sku: 'SKU',
};

function formatZodIssue(issue: ZodError['errors'][number]): string {
  const rawField = issue.path[issue.path.length - 1];
  const label = rawField ? FIELD_LABELS[String(rawField)] || String(rawField) : '';
  return label ? `${label}: ${issue.message}` : issue.message;
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
      },
    });
    return;
  }

  if (err instanceof ZodError) {
    res.status(400).json({
      success: false,
      error: {
        code: 'VALIDATION_ERROR',
        message: err.errors.map(formatZodIssue).join(' '),
        details: err.errors,
      },
    });
    return;
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === 'P2002') {
      const target = (err.meta?.target as string[] | undefined)?.join(', ') || 'field';
      res.status(409).json({
        success: false,
        error: {
          code: 'DUPLICATE_ENTRY',
          message: `A record with this ${target} already exists.`,
        },
      });
      return;
    }
    if (err.code === 'P2003') {
      res.status(400).json({
        success: false,
        error: {
          code: 'REFERENCE_CONSTRAINT',
          message: 'Operation violates a related record constraint.',
        },
      });
      return;
    }
    if (err.code === 'P2025') {
      res.status(404).json({
        success: false,
        error: {
          code: 'NOT_FOUND',
          message: 'Requested record was not found.',
        },
      });
      return;
    }
  }

  console.error('[API Error]', err);
  res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: err instanceof Error ? err.message : 'An unexpected internal error occurred.',
    },
  });
}

export async function recordAuditLog(params: {
  userId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  details?: Record<string, unknown>;
}): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        userId: params.userId ?? null,
        action: params.action,
        entityType: params.entityType,
        entityId: params.entityId ?? null,
        details: (params.details ?? {}) as Prisma.InputJsonValue,
      },
    });
  } catch (err) {
    console.error('[AuditLog Error]', err);
  }
}
