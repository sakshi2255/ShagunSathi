import jwt, { type SignOptions } from 'jsonwebtoken';
import { getConfig } from '../config/env.js';
import type { UserRole } from '../types/models.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';
import type { AuthContext } from '../utils/http.js';

export function signToken(payload: AuthContext): string {
  const cfg = getConfig();
  return jwt.sign(payload, cfg.jwtSecret, {
    expiresIn: cfg.jwtExpiresIn as SignOptions['expiresIn'],
  });
}

export function verifyToken(token: string): AuthContext {
  const cfg = getConfig();
  try {
    const decoded = jwt.verify(token, cfg.jwtSecret) as AuthContext;
    if (!decoded?.userId || !decoded?.email) {
      throw new UnauthorizedError('Invalid token payload.');
    }
    return {
      userId: decoded.userId,
      email: decoded.email,
      name: decoded.name,
      roles: Array.isArray(decoded.roles) ? decoded.roles : [],
    };
  } catch {
    throw new UnauthorizedError('Invalid or expired authentication token.');
  }
}

export function parseAuthHeader(authHeader?: string): AuthContext | null {
  if (!authHeader) return null;
  const [scheme, token] = authHeader.split(' ');
  if (!scheme || scheme.toLowerCase() !== 'bearer' || !token) return null;
  try {
    return verifyToken(token.trim());
  } catch {
    return null;
  }
}

export function requireAuth(auth: AuthContext | null): AuthContext {
  if (!auth) throw new UnauthorizedError('Please sign in to continue.');
  return auth;
}

export function requireRole(auth: AuthContext | null, ...allowed: UserRole[]): AuthContext {
  const user = requireAuth(auth);
  if (user.roles.includes('admin')) return user;
  const has = allowed.some((r) => user.roles.includes(r));
  if (!has) {
    throw new ForbiddenError(`This action requires one of these roles: ${allowed.join(', ')}.`);
  }
  return user;
}
