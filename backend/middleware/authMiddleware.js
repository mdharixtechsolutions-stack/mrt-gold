/**
 * MRT Gold - Centralized Auth & Permission Middleware
 * Wraps JWT token verification, role checking, branch assignment, and login window enforcement.
 */
import { requireAuth, requirePermission, requireCrudPermission, verifyToken } from '../routes/auth.js';

export {
  requireAuth,
  requirePermission,
  requireCrudPermission,
  verifyToken
};

export default {
  requireAuth,
  requirePermission,
  requireCrudPermission,
  verifyToken
};
