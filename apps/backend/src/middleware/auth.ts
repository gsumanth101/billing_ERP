import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { PermissionKey, hasPermission } from '@mobileshop/shared';
import { config } from '../config/env';
import { prisma } from '../db/prisma';
import { AppError } from './errorHandler';

export interface AuthUser {
  id: string;
  username: string;
  fullName: string;
  roleId: string;
  roleName: string;
  branchId: string;
  permissions: string[];
}

declare global {
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function signToken(user: { id: string; username: string; roleId: string; branchId: string }): string {
  return jwt.sign(
    {
      sub: user.id,
      username: user.username,
      roleId: user.roleId,
      branchId: user.branchId,
    },
    config.jwtSecret,
    { expiresIn: config.jwtExpiresIn as jwt.SignOptions['expiresIn'] }
  );
}

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const authHeader = req.headers.authorization;
    const token =
      authHeader && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7)
        : (req.query.token as string | undefined);

    if (!token) {
      throw new AppError('Authentication required.', 401, 'UNAUTHORIZED');
    }

    let decoded: jwt.JwtPayload;
    try {
      decoded = jwt.verify(token, config.jwtSecret) as jwt.JwtPayload;
    } catch {
      throw new AppError('Invalid or expired session token.', 401, 'TOKEN_INVALID');
    }

    const user = await prisma.user.findUnique({
      where: { id: String(decoded.sub) },
      include: { role: true },
    });

    if (!user || !user.isActive) {
      throw new AppError('User account is inactive or no longer exists.', 401, 'ACCOUNT_INACTIVE');
    }

    const requestedBranchId = req.headers['x-branch-id'] as string | undefined;

    req.user = {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      roleId: user.roleId,
      roleName: user.role.name,
      branchId: requestedBranchId || user.branchId,
      permissions: user.role.permissions,
    };

    next();
  } catch (err) {
    next(err);
  }
}

export function requirePermission(required: PermissionKey | PermissionKey[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new AppError('Authentication required.', 401, 'UNAUTHORIZED'));
      return;
    }
    if (!hasPermission(req.user.permissions, required)) {
      next(new AppError('You do not have permission to perform this action.', 403, 'FORBIDDEN'));
      return;
    }
    next();
  };
}
