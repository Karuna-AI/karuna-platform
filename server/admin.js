/**
 * Admin Panel API Module
 *
 * Handles admin authentication (passwordless invite flow), user management,
 * circle management, system metrics, audit logs, and feature flags.
 */

const express = require('express');
const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const db = require('./db');
const router = express.Router();
const { escapeHtml } = require('./utils');

// Base URL of the user-facing app, used to build single-use setup/reset links.
const APP_BASE_URL = process.env.APP_BASE_URL || 'http://localhost:3020';

function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex');
}

let resend = null;
try {
  const { Resend } = require('resend');
  if (process.env.RESEND_API_KEY) resend = new Resend(process.env.RESEND_API_KEY);
} catch (_) {}
const FROM_EMAIL = process.env.FROM_EMAIL || 'Karuna <noreply@karunaapp.in>';

async function sendAdminWelcomeEmail(email, name) {
  if (!resend) return;
  try {
    // The creating admin chose the password and shares it out-of-band.
    // Never email plaintext credentials.
    await resend.emails.send({
      from: FROM_EMAIL,
      to: email,
      subject: 'Your Karuna Admin Account',
      html: `<p>Hi ${escapeHtml(name)},</p>
<p>Your Karuna admin account has been created.</p>
<p><strong>Email:</strong> ${escapeHtml(email)}</p>
<p>Please ask the administrator who created your account for your sign-in credentials, then log in and change your password immediately.</p>`,
    });
  } catch (err) {
    console.error('Admin welcome email failed:', err.message);
  }
}

async function sendUserSetupEmail(email, name, setupUrl) {
  if (!resend) return;
  try {
    await resend.emails.send({
      from: FROM_EMAIL,
      to: email,
      subject: 'Your Karuna Account',
      html: `<p>Hi ${escapeHtml(name)},</p>
<p>An account has been created for you on Karuna.</p>
<p><strong>Email:</strong> ${escapeHtml(email)}</p>
<p>Click the link below to set your password and activate your account. This link is single-use and expires in 24 hours.</p>
<p><a href="${escapeHtml(setupUrl)}">Set your password</a></p>`,
    });
  } catch (err) {
    console.error('User setup email failed:', err.message);
  }
}

async function sendPasswordResetEmail(email, name, resetUrl) {
  if (!resend) return;
  try {
    await resend.emails.send({
      from: FROM_EMAIL,
      to: email,
      subject: 'Your Karuna Password Has Been Reset',
      html: `<p>Hi ${escapeHtml(name)},</p>
<p>An admin has initiated a password reset for your Karuna account.</p>
<p>Click the link below to choose a new password. This link is single-use and expires in 1 hour. If you did not expect this, please contact support.</p>
<p><a href="${escapeHtml(resetUrl)}">Choose a new password</a></p>`,
    });
  } catch (err) {
    console.error('Password reset email failed:', err.message);
  }
}

function validate(schema) {
  return (req, res, next) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({ error: 'Validation failed', details: result.error.issues.map(i => i.message) });
    }
    req.body = result.data;
    next();
  };
}

const createUserSchema = z.object({
  email: z.string().email(),
  name: z.string().min(1),
  phone: z.string().optional(),
});

const suspendUserSchema = z.object({
  reason: z.string().min(1),
});

const createFeatureFlagSchema = z.object({
  name: z.string().min(1),
  description: z.string().optional(),
  is_enabled: z.boolean().optional(),
  enabled_for_all: z.boolean().optional(),
});

const updateFeatureFlagSchema = z.object({
  is_enabled: z.boolean().optional(),
  enabled_for_all: z.boolean().optional(),
  rollout_percentage: z.number().int().min(0).max(100).optional(),
  enabled_user_ids: z.array(z.string()).optional(),
  enabled_circle_ids: z.array(z.string()).optional(),
});

const updateSettingSchema = z.object({
  value: z.unknown(),
});

// Defense-in-depth: Verify custom header on mutating requests
// Browsers won't send X-Requested-With cross-origin without CORS preflight
router.use((req, res, next) => {
  if (['POST', 'PUT', 'DELETE', 'PATCH'].includes(req.method)) {
    if (req.headers['x-requested-with'] !== 'XMLHttpRequest') {
      return res.status(403).json({ error: 'Forbidden: missing required header' });
    }
  }
  next();
});

const BCRYPT_ROUNDS = 12;

// ============================================================================
// Rate Limiting Configuration
// ============================================================================

// Admin login rate limiter: 5 attempts per 15 minutes per IP (stricter for admin)
const adminLoginRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 5,
  message: { error: 'Too many login attempts, please try again after 15 minutes' },
  standardHeaders: true,
  legacyHeaders: false,
  handler: (req, res, next, options) => {
    console.warn(`[RateLimit] Admin login rate limit exceeded for IP: ${req.ip}`);
    res.status(429).json(options.message);
  },
});

// Destructive admin actions: 10 per minute per admin ID
const adminActionLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  keyGenerator: (req) => req.admin?.id || (req.ip || '').replace(/^::ffff:/, ''),
  message: { error: 'Too many admin actions. Please slow down.' },
  standardHeaders: true,
  legacyHeaders: false,
  validate: { keyGeneratorIpFallback: false },
});

// ============================================================================
// Configuration
// ============================================================================

const ADMIN_JWT_SECRET = process.env.ADMIN_JWT_SECRET;
const ADMIN_JWT_EXPIRES_IN = '24h';

// Admin role permissions
const ADMIN_ROLE_PERMISSIONS = {
  super_admin: {
    canManageAdmins: true,
    canManageUsers: true,
    canManageCircles: true,
    canManageSettings: true,
    canManageFeatureFlags: true,
    canViewMetrics: true,
    canViewAuditLogs: true,
    canSendNotifications: true,
    canExportData: true,
  },
  admin: {
    canManageAdmins: false,
    canManageUsers: true,
    canManageCircles: true,
    canManageSettings: false,
    canManageFeatureFlags: true,
    canViewMetrics: true,
    canViewAuditLogs: true,
    canSendNotifications: true,
    canExportData: true,
  },
  support: {
    canManageAdmins: false,
    canManageUsers: true,
    canManageCircles: true,
    canManageSettings: false,
    canManageFeatureFlags: false,
    canViewMetrics: true,
    canViewAuditLogs: true,
    canSendNotifications: false,
    canExportData: false,
  },
};

// ============================================================================
// Helper Functions
// ============================================================================

async function hashPassword(password) {
  return bcrypt.hash(password, BCRYPT_ROUNDS);
}

async function verifyPassword(password, hash, adminId = null) {
  if (hash.startsWith('$2b$') || hash.startsWith('$2a$')) {
    return bcrypt.compare(password, hash);
  } else {
    // Legacy SHA-256 hash - verify and auto-upgrade to bcrypt
    const legacyHash = crypto.createHash('sha256').update(password + ADMIN_JWT_SECRET).digest('hex');
    const matches = hash === legacyHash;
    if (matches && adminId) {
      console.warn(`[Security] Upgrading legacy SHA-256 hash to bcrypt for admin ${adminId}`);
      try {
        const newHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
        await db.query('UPDATE admin_users SET password_hash = $1 WHERE id = $2', [newHash, adminId]);
      } catch (err) {
        console.error('[Security] Failed to upgrade admin password hash:', err.message);
      }
    }
    return matches;
  }
}

function createAdminJWT(admin) {
  return jwt.sign(
    // tv = token_version from the admin_users row; bumping it invalidates all
    // previously issued admin tokens. Defaults to 1 for rows created before
    // the token_version migration ran.
    { id: admin.id, email: admin.email, name: admin.name, role: admin.role, tv: admin.token_version ?? 1 },
    ADMIN_JWT_SECRET,
    { expiresIn: ADMIN_JWT_EXPIRES_IN }
  );
}

function verifyAdminJWT(token) {
  try {
    // Pin the algorithm: without this, jwt.verify would accept tokens signed
    // with any algorithm the library supports (algorithm-confusion attacks).
    return jwt.verify(token, ADMIN_JWT_SECRET, { algorithms: ['HS256'] });
  } catch (error) {
    // Log admin JWT verification failures for security monitoring
    if (error.name === 'TokenExpiredError') {
      console.warn('[AdminAuth] JWT expired:', { expiredAt: error.expiredAt });
    } else if (error.name === 'JsonWebTokenError') {
      console.warn('[AdminAuth] Invalid JWT:', { message: error.message });
    } else if (error.name === 'NotBeforeError') {
      console.warn('[AdminAuth] JWT not yet valid:', { date: error.date });
    } else {
      console.warn('[AdminAuth] JWT verification failed:', { error: error.message });
    }
    return null;
  }
}

async function logAdminAction(adminId, adminEmail, action, resourceType, resourceId, oldValue, newValue, req) {
  try {
    await db.query(
      `INSERT INTO admin_audit_logs (admin_id, admin_email, action, resource_type, resource_id, old_value, new_value, ip_address, user_agent)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [adminId, adminEmail, action, resourceType, resourceId,
       oldValue != null ? JSON.stringify(typeof oldValue === 'string' ? { value: oldValue } : oldValue) : null,
       newValue != null ? JSON.stringify(typeof newValue === 'string' ? { value: newValue } : newValue) : null,
       req.ip, req.headers['user-agent']]
    );
  } catch (error) {
    console.error('Failed to log admin action:', error);
  }
}

// ============================================================================
// Cookie helpers
// ============================================================================

const IS_PRODUCTION = process.env.NODE_ENV === 'production';

const ADMIN_COOKIE_NAME = 'karuna_admin';
const ADMIN_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: IS_PRODUCTION,
  sameSite: IS_PRODUCTION ? 'none' : 'lax',
  maxAge: 24 * 60 * 60 * 1000,
  path: '/',
};

function getCookie(req, name) {
  const header = req.headers.cookie;
  if (!header) return null;
  const match = header.split(';').map(s => s.trim()).find(s => s.startsWith(`${name}=`));
  return match ? match.slice(name.length + 1) : null;
}

// ============================================================================
// Authentication Middleware
// ============================================================================

async function adminAuthMiddleware(req, res, next) {
  // Prefer httpOnly cookie; fall back to Bearer header for API clients
  let token = getCookie(req, ADMIN_COOKIE_NAME);
  if (!token) {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.substring(7);
    }
  }

  if (!token) {
    return res.status(401).json({ error: 'No token provided' });
  }

  const decoded = verifyAdminJWT(token);

  if (!decoded) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }

  // Session revocation: the admin JWT carries token_version at issue time;
  // a mismatch with the stored version rejects the token. Fail closed: a
  // token without a tv claim is rejected.
  try {
    const adminResult = await db.query(
      'SELECT id, email, name, role, is_active, token_version FROM admin_users WHERE id = $1',
      [decoded.id]
    );
    if (adminResult.rows.length === 0 || adminResult.rows[0].is_active === false) {
      return res.status(401).json({ error: 'Admin account no longer exists or is deactivated' });
    }
    const admin = adminResult.rows[0];
    if (decoded.tv !== admin.token_version) {
      return res.status(401).json({ error: 'Session revoked. Please sign in again.' });
    }
    req.admin = admin;
    req.adminPermissions = ADMIN_ROLE_PERMISSIONS[admin.role] || {};
  } catch (error) {
    console.error('Admin auth middleware error:', error);
    return res.status(500).json({ error: 'Authentication failed' });
  }
  next();
}

function requirePermission(permission) {
  return (req, res, next) => {
    if (!req.adminPermissions[permission]) {
      return res.status(403).json({ error: 'Permission denied' });
    }
    next();
  };
}

// CSRF validation middleware (double-submit cookie pattern)
function csrfMiddleware(req, res, next) {
  // Only validate when the request was authenticated via cookie
  const hasCookie = !!getCookie(req, ADMIN_COOKIE_NAME);
  if (!hasCookie) return next();

  const cookieToken = getCookie(req, 'csrf-token');
  const headerToken = req.headers['x-csrf-token'];

  if (!cookieToken || !headerToken) {
    return res.status(403).json({ error: 'CSRF token missing' });
  }

  if (cookieToken !== headerToken) {
    return res.status(403).json({ error: 'CSRF token mismatch' });
  }

  next();
}

// Apply CSRF validation to all mutating routes
router.use((req, res, next) => {
  const method = req.method.toUpperCase();
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    return csrfMiddleware(req, res, next);
  }
  next();
});

// ============================================================================
// Auth Routes
// ============================================================================

// Admin login
router.post('/auth/login', adminLoginRateLimiter, async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const result = await db.query(
      'SELECT * FROM admin_users WHERE email = $1 AND is_active = true',
      [email.toLowerCase()]
    );

    if (result.rows.length === 0) {
      await logAdminAction(null, email.toLowerCase(), 'login_failed', 'admin', null, null, { reason: 'unknown_email' }, req);
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const admin = result.rows[0];

    const passwordValid = await verifyPassword(password, admin.password_hash, admin.id);
    if (!passwordValid) {
      await logAdminAction(admin.id, admin.email, 'login_failed', 'admin', admin.id, null, { reason: 'invalid_password' }, req);
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    // Update login stats
    await db.query(
      'UPDATE admin_users SET last_login_at = CURRENT_TIMESTAMP, login_count = login_count + 1 WHERE id = $1',
      [admin.id]
    );

    const token = createAdminJWT(admin);

    await logAdminAction(admin.id, admin.email, 'login', 'admin', admin.id, null, null, req);

    res.cookie(ADMIN_COOKIE_NAME, token, ADMIN_COOKIE_OPTIONS);
    // Set readable CSRF token cookie (non-httpOnly, for the double-submit pattern)
    res.cookie('csrf-token', crypto.randomUUID(), {
      httpOnly: false,
      secure: IS_PRODUCTION,
      sameSite: IS_PRODUCTION ? 'none' : 'lax',
      maxAge: 24 * 60 * 60 * 1000,
      path: '/',
    });
    res.json({
      success: true,
      token,
      admin: {
        id: admin.id,
        email: admin.email,
        name: admin.name,
        role: admin.role,
        permissions: ADMIN_ROLE_PERMISSIONS[admin.role],
      },
    });
  } catch (error) {
    console.error('Admin login error:', error);
    res.status(500).json({ error: 'Login failed' });
  }
});

// Admin logout — clears httpOnly cookie and CSRF token cookie
router.post('/auth/logout', (req, res) => {
  res.clearCookie(ADMIN_COOKIE_NAME, {
    httpOnly: true,
    secure: IS_PRODUCTION,
    sameSite: IS_PRODUCTION ? 'none' : 'lax',
    path: '/',
  });
  res.clearCookie('csrf-token', {
    httpOnly: false,
    secure: IS_PRODUCTION,
    sameSite: IS_PRODUCTION ? 'none' : 'lax',
    path: '/',
  });
  res.json({ success: true });
});

// Get current admin
router.get('/auth/me', adminAuthMiddleware, async (req, res) => {
  try {
    const result = await db.query(
      'SELECT id, email, name, role, last_login_at FROM admin_users WHERE id = $1',
      [req.admin.id]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Admin not found' });
    }

    const admin = result.rows[0];

    res.json({
      admin: {
        ...admin,
        permissions: ADMIN_ROLE_PERMISSIONS[admin.role],
      },
    });
  } catch (error) {
    console.error('Get admin profile error:', error);
    res.status(500).json({ error: 'Failed to get profile' });
  }
});

// Create admin (super_admin only) — passwordless invite flow
router.post('/auth/create', adminAuthMiddleware, requirePermission('canManageAdmins'), async (req, res) => {
  try {
    const { email, name, role } = req.body;

    if (!email || !name) {
      return res.status(400).json({ error: 'Email and name are required' });
    }

    if (role && !['admin', 'support'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role' });
    }

    const existing = await db.query('SELECT id FROM admin_users WHERE email = $1', [email.toLowerCase()]);
    if (existing.rows.length > 0) {
      return res.status(400).json({ error: 'Email already exists' });
    }

    // Insert with a random unusable password hash — they must set their own via invite link
    const placeholderHash = await bcrypt.hash(crypto.randomBytes(32).toString('hex'), 12);
    const result = await db.query(
      `INSERT INTO admin_users (email, password_hash, name, role, created_by)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id, email, name, role`,
      [email.toLowerCase(), placeholderHash, name, role || 'admin', req.admin.id]
    );
    const newAdmin = result.rows[0];

    // Generate a single-use setup token (24 h expiry)
    const setupToken = generateToken();
    const tokenHash = hashToken(setupToken);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await db.query(
      `INSERT INTO admin_setup_tokens (admin_id, token_hash, expires_at) VALUES ($1, $2, $3)`,
      [newAdmin.id, tokenHash, expiresAt]
    );

    const adminPortalUrl = process.env.ADMIN_PORTAL_URL || 'https://admin.karunaapp.in';
    const setupUrl = `${adminPortalUrl}/setup?token=${setupToken}`;
    await sendUserSetupEmail(email, name, setupUrl);

    await logAdminAction(req.admin.id, req.admin.email, 'create_admin', 'admin', newAdmin.id, null, { email, name, role }, req);

    res.json({ success: true, admin: newAdmin });
  } catch (error) {
    console.error('Create admin error:', error);
    res.status(500).json({ error: 'Failed to create admin' });
  }
});

// Complete admin setup — set password via invite token
router.post('/auth/setup', async (req, res) => {
  try {
    const { token, password } = req.body;
    if (!token || !password || password.length < 8) {
      return res.status(400).json({ error: 'Token and password (min 8 chars) are required' });
    }

    const tokenHash = hashToken(token);
    const row = await db.query(
      `SELECT ast.admin_id, ast.expires_at
       FROM admin_setup_tokens ast
       WHERE ast.token_hash = $1`,
      [tokenHash]
    );

    if (row.rows.length === 0) {
      return res.status(400).json({ error: 'Invalid or already used setup link' });
    }

    if (new Date(row.rows[0].expires_at) < new Date()) {
      return res.status(400).json({ error: 'Setup link has expired. Ask a super admin to resend the invite.' });
    }

    const adminId = row.rows[0].admin_id;
    const passwordHash = await bcrypt.hash(password, 12);
    await db.query(
      `UPDATE admin_users SET password_hash = $1, updated_at = CURRENT_TIMESTAMP WHERE id = $2`,
      [passwordHash, adminId]
    );
    await db.query(`DELETE FROM admin_setup_tokens WHERE token_hash = $1`, [tokenHash]);

    const adminRow = await db.query(
      `SELECT id, email, name, role FROM admin_users WHERE id = $1`,
      [adminId]
    );
    const admin = adminRow.rows[0];
    const jwtToken = createAdminJWT(admin);
    res.cookie('admin_token', jwtToken, { httpOnly: true, secure: true, sameSite: 'lax', maxAge: 7 * 24 * 60 * 60 * 1000 });
    res.json({ success: true, admin });
  } catch (error) {
    console.error('Admin setup error:', error);
    res.status(500).json({ error: 'Failed to complete setup' });
  }
});

// List all admins (super_admin only)
router.get('/admins', adminAuthMiddleware, requirePermission('canManageAdmins'), async (req, res) => {
  try {
    const result = await db.query(
      `SELECT id, email, name, role, created_at,
        EXISTS (SELECT 1 FROM admin_setup_tokens t WHERE t.admin_id = admin_users.id AND t.expires_at > NOW()) AS invite_pending
       FROM admin_users ORDER BY created_at DESC`
    );
    res.json({ admins: result.rows });
  } catch (error) {
    console.error('List admins error:', error);
    res.status(500).json({ error: 'Failed to list admins' });
  }
});

// Delete admin (super_admin only, cannot delete yourself or last super_admin)
router.delete('/admins/:id', adminAuthMiddleware, requirePermission('canManageAdmins'), async (req, res) => {
  try {
    const { id } = req.params;

    if (id === req.admin.id) {
      return res.status(400).json({ error: 'You cannot delete your own account' });
    }

    const target = await db.query('SELECT id, role FROM admin_users WHERE id = $1', [id]);
    if (target.rows.length === 0) {
      return res.status(404).json({ error: 'Admin not found' });
    }

    if (target.rows[0].role === 'super_admin') {
      const count = await db.query(`SELECT COUNT(*) FROM admin_users WHERE role = 'super_admin'`);
      if (parseInt(count.rows[0].count) <= 1) {
        return res.status(400).json({ error: 'Cannot delete the last super admin' });
      }
    }

    await db.query('DELETE FROM admin_users WHERE id = $1', [id]);
    await logAdminAction(req.admin.id, req.admin.email, 'delete_admin', 'admin', id, null, {}, req);

    res.json({ success: true });
  } catch (error) {
    console.error('Delete admin error:', error);
    res.status(500).json({ error: 'Failed to delete admin' });
  }
});

// Resend invite (super_admin only — invalidates old token, issues a fresh 24h one)
router.post('/admins/:id/resend-invite', adminAuthMiddleware, requirePermission('canManageAdmins'), async (req, res) => {
  try {
    const { id } = req.params;

    const result = await db.query('SELECT id, email, name FROM admin_users WHERE id = $1', [id]);
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Admin not found' });
    }
    const target = result.rows[0];

    // Invalidate any existing tokens and issue a fresh one
    await db.query('DELETE FROM admin_setup_tokens WHERE admin_id = $1', [id]);
    const setupToken = generateToken();
    const tokenHash = hashToken(setupToken);
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    await db.query(
      `INSERT INTO admin_setup_tokens (admin_id, token_hash, expires_at) VALUES ($1, $2, $3)`,
      [id, tokenHash, expiresAt]
    );

    const adminPortalUrl = process.env.ADMIN_PORTAL_URL || 'https://admin.karunaapp.in';
    const setupUrl = `${adminPortalUrl}/setup?token=${setupToken}`;
    await sendUserSetupEmail(target.email, target.name, setupUrl);

    await logAdminAction(req.admin.id, req.admin.email, 'resend_invite', 'admin', id, null, {}, req);

    res.json({ success: true });
  } catch (error) {
    console.error('Resend invite error:', error);
    res.status(500).json({ error: 'Failed to resend invite' });
  }
});

// ============================================================================
// User Management Routes
// ============================================================================

// List all users
router.get('/users', adminAuthMiddleware, requirePermission('canManageUsers'), async (req, res) => {
  try {
    const { page = 1, limit = 50, search, status } = req.query;
    const safeLimit = Math.min(parseInt(limit) || 50, 500);
    const offset = (parseInt(page) - 1) * safeLimit;

    let query = `
      SELECT u.id, u.email, u.name, u.phone, u.is_active, u.is_verified,
             u.suspended_at, u.last_login_at, u.login_count, u.created_at,
             COUNT(cm.id) as circle_count
      FROM users u
      LEFT JOIN circle_members cm ON u.id = cm.user_id
    `;
    const params = [];
    const conditions = [];

    if (search) {
      conditions.push(`(u.email ILIKE $${params.length + 1} OR u.name ILIKE $${params.length + 1})`);
      params.push(`%${search}%`);
    }

    if (status === 'active') {
      conditions.push('u.is_active = true AND u.suspended_at IS NULL');
    } else if (status === 'suspended') {
      conditions.push('u.suspended_at IS NOT NULL');
    } else if (status === 'inactive') {
      conditions.push('u.is_active = false');
    }

    if (conditions.length > 0) {
      query += ' WHERE ' + conditions.join(' AND ');
    }

    query += ' GROUP BY u.id ORDER BY u.created_at DESC';
    query += ` LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    params.push(safeLimit, offset);

    const result = await db.query(query, params);

    // Get total count
    let countQuery = 'SELECT COUNT(*) FROM users u';
    if (conditions.length > 0) {
      countQuery += ' WHERE ' + conditions.join(' AND ');
    }
    const countResult = await db.query(countQuery, params.slice(0, -2));
    const total = parseInt(countResult.rows[0].count);

    res.json({
      users: result.rows,
      pagination: {
        page: parseInt(page),
        limit: safeLimit,
        total,
        pages: Math.ceil(total / safeLimit),
      },
    });
  } catch (error) {
    console.error('List users error:', error);
    res.status(500).json({ error: 'Failed to list users' });
  }
});

// Get user details
router.get('/users/:userId', adminAuthMiddleware, requirePermission('canManageUsers'), async (req, res) => {
  try {
    const { userId } = req.params;

    const userResult = await db.query(
      `SELECT u.*,
              (SELECT COUNT(*) FROM circle_members WHERE user_id = u.id) as circle_count
       FROM users u WHERE u.id = $1`,
      [userId]
    );

    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    const user = userResult.rows[0];
    delete user.password_hash;

    // Get user's circles
    const circlesResult = await db.query(
      `SELECT cc.*, cm.role, cm.joined_at
       FROM care_circles cc
       JOIN circle_members cm ON cc.id = cm.circle_id
       WHERE cm.user_id = $1`,
      [userId]
    );

    // Get recent activity
    const activityResult = await db.query(
      `SELECT * FROM audit_logs WHERE user_id = $1 ORDER BY created_at DESC LIMIT 20`,
      [userId]
    );

    res.json({
      user,
      circles: circlesResult.rows,
      recentActivity: activityResult.rows,
    });
  } catch (error) {
    console.error('Get user details error:', error);
    res.status(500).json({ error: 'Failed to get user details' });
  }
});

// Suspend user
router.post('/users/:userId/suspend', adminAuthMiddleware, requirePermission('canManageUsers'), adminActionLimiter, validate(suspendUserSchema), async (req, res) => {
  try {
    const { userId } = req.params;
    const { reason } = req.body;

    if (!reason || reason.trim().length === 0) {
      return res.status(400).json({ error: 'Suspension reason is required' });
    }

    const oldResult = await db.query('SELECT is_active, suspended_at FROM users WHERE id = $1', [userId]);
    if (oldResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    await db.query(
      `UPDATE users SET is_active = false, suspended_at = CURRENT_TIMESTAMP, suspended_reason = $1, suspended_by = $2
       WHERE id = $3`,
      [reason, req.admin.id, userId]
    );

    await logAdminAction(req.admin.id, req.admin.email, 'suspend_user', 'user', userId, oldResult.rows[0], { suspended: true, reason }, req);

    res.json({ success: true });
  } catch (error) {
    console.error('Suspend user error:', error);
    res.status(500).json({ error: 'Failed to suspend user' });
  }
});

// Unsuspend user
router.post('/users/:userId/unsuspend', adminAuthMiddleware, requirePermission('canManageUsers'), adminActionLimiter, async (req, res) => {
  try {
    const { userId } = req.params;

    const oldResult = await db.query('SELECT suspended_at, suspended_reason FROM users WHERE id = $1', [userId]);
    if (oldResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }

    await db.query(
      'UPDATE users SET is_active = true, suspended_at = NULL, suspended_reason = NULL, suspended_by = NULL WHERE id = $1',
      [userId]
    );

    await logAdminAction(req.admin.id, req.admin.email, 'unsuspend_user', 'user', userId, oldResult.rows[0], { suspended: false }, req);

    res.json({ success: true });
  } catch (error) {
    console.error('Unsuspend user error:', error);
    res.status(500).json({ error: 'Failed to unsuspend user' });
  }
});

// Reset user password — issues a single-use reset link instead of an
// admin-chosen password. The plaintext password is never emailed; the user
// sets their own password via the link (hashed token, 1h expiry, following
// the existing password-reset token pattern). Bumps token_version immediately
// so existing sessions are revoked even before the link is used.
router.post('/users/:userId/reset-password', adminAuthMiddleware, requirePermission('canManageUsers'), adminActionLimiter, async (req, res) => {
  try {
    const { userId } = req.params;

    const userResult = await db.query(
      'SELECT id, email, name FROM users WHERE id = $1',
      [userId]
    );
    if (userResult.rows.length === 0) {
      return res.status(404).json({ error: 'User not found' });
    }
    const { email: userEmail, name: userName } = userResult.rows[0];

    // Revoke existing sessions now — the credential is being rotated.
    await db.query(
      'UPDATE users SET token_version = token_version + 1 WHERE id = $1',
      [userId]
    );

    const resetToken = generateToken();
    const expiresAt = new Date(Date.now() + 60 * 60 * 1000); // 1 hour
    await db.query('DELETE FROM password_reset_tokens WHERE user_id = $1', [userId]);
    await db.query(
      'INSERT INTO password_reset_tokens (user_id, token, expires_at) VALUES ($1, $2, $3)',
      [userId, hashToken(resetToken), expiresAt]
    );

    const resetUrl = `${APP_BASE_URL}/reset-password?token=${resetToken}`;
    await sendPasswordResetEmail(userEmail, userName, resetUrl);

    await logAdminAction(req.admin.id, req.admin.email, 'reset_password', 'user', userId, null, { passwordReset: true, viaLink: true }, req);

    res.json({ success: true });
  } catch (error) {
    console.error('Reset password error:', error);
    res.status(500).json({ error: 'Failed to reset password' });
  }
});

// Create user account (admin-provisioned; is_verified=true). No temporary
// password is generated or returned — the user receives a single-use setup
// link (hashed token, 24h expiry, following the password-reset token pattern)
// and chooses their own password.
router.post('/users', adminAuthMiddleware, requirePermission('canManageUsers'), adminActionLimiter, validate(createUserSchema), async (req, res) => {
  try {
    const { email, name, phone } = req.body;

    if (!email || !name) {
      return res.status(400).json({ error: 'Email and name are required' });
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      return res.status(400).json({ error: 'Invalid email address' });
    }

    const existing = await db.query('SELECT id FROM users WHERE email = $1', [email.toLowerCase()]);
    if (existing.rows.length > 0) {
      return res.status(409).json({ error: 'A user with this email already exists' });
    }

    // Unhashable placeholder: the account has no usable password until the
    // setup link is redeemed. Random 32 bytes hashed with bcrypt.
    const placeholderHash = await hashPassword(crypto.randomBytes(32).toString('hex'));

    const result = await db.query(
      `INSERT INTO users (email, password_hash, name, phone, is_verified)
       VALUES ($1, $2, $3, $4, true)
       RETURNING id, email, name, phone, is_verified, is_active, created_at`,
      [email.toLowerCase(), placeholderHash, name.trim(), phone || null]
    );
    const newUser = result.rows[0];

    const setupToken = generateToken();
    const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000); // 24 hours
    await db.query(
      'INSERT INTO password_reset_tokens (user_id, token, expires_at) VALUES ($1, $2, $3)',
      [newUser.id, hashToken(setupToken), expiresAt]
    );

    const setupUrl = `${APP_BASE_URL}/reset-password?token=${setupToken}`;
    await sendUserSetupEmail(email, newUser.name, setupUrl);

    await logAdminAction(req.admin.id, req.admin.email, 'create_user', 'user', newUser.id, null, { email, name }, req);

    res.status(201).json({ success: true, user: newUser });
  } catch (error) {
    console.error('Create user error:', error);
    res.status(500).json({ error: 'Failed to create user' });
  }
});

// ============================================================================
// Care Circle Management Routes
// ============================================================================

// List all circles
router.get('/circles', adminAuthMiddleware, requirePermission('canManageCircles'), async (req, res) => {
  try {
    const { page = 1, limit = 50, search } = req.query;
    const safeLimit = Math.min(parseInt(limit) || 50, 500);
    const offset = (parseInt(page) - 1) * safeLimit;

    let query = `
      SELECT cc.*,
             (SELECT COUNT(*) FROM circle_members WHERE circle_id = cc.id) as member_count,
             (SELECT u.name FROM users u JOIN circle_members cm ON u.id = cm.user_id
              WHERE cm.circle_id = cc.id AND cm.role = 'owner' LIMIT 1) as owner_name
      FROM care_circles cc
    `;
    const params = [];

    if (search) {
      query += ` WHERE cc.name ILIKE $1 OR cc.care_recipient_name ILIKE $1`;
      params.push(`%${search}%`);
    }

    query += ' ORDER BY cc.created_at DESC';
    query += ` LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    params.push(safeLimit, offset);

    const result = await db.query(query, params);

    // Get total count
    let countQuery = 'SELECT COUNT(*) FROM care_circles cc';
    if (search) {
      countQuery += ` WHERE cc.name ILIKE $1 OR cc.care_recipient_name ILIKE $1`;
    }
    const countResult = await db.query(countQuery, search ? [`%${search}%`] : []);
    const total = parseInt(countResult.rows[0].count);

    res.json({
      circles: result.rows,
      pagination: {
        page: parseInt(page),
        limit: safeLimit,
        total,
        pages: Math.ceil(total / safeLimit),
      },
    });
  } catch (error) {
    console.error('List circles error:', error);
    res.status(500).json({ error: 'Failed to list circles' });
  }
});

// Get circle details
router.get('/circles/:circleId', adminAuthMiddleware, requirePermission('canManageCircles'), async (req, res) => {
  try {
    const { circleId } = req.params;

    const circleResult = await db.query('SELECT * FROM care_circles WHERE id = $1', [circleId]);
    if (circleResult.rows.length === 0) {
      return res.status(404).json({ error: 'Circle not found' });
    }

    const circle = circleResult.rows[0];

    // Get members
    const membersResult = await db.query(
      `SELECT cm.*, u.email, u.name
       FROM circle_members cm
       JOIN users u ON cm.user_id = u.id
       WHERE cm.circle_id = $1`,
      [circleId]
    );

    // Get stats
    const statsResult = await db.query(`
      SELECT
        (SELECT COUNT(*) FROM vault_medications WHERE circle_id = $1) as medications,
        (SELECT COUNT(*) FROM vault_appointments WHERE circle_id = $1 AND status = 'scheduled') as appointments,
        (SELECT COUNT(*) FROM vault_notes WHERE circle_id = $1) as notes,
        (SELECT COUNT(*) FROM health_data WHERE circle_id = $1) as health_records,
        (SELECT COUNT(*) FROM caregiver_alerts WHERE circle_id = $1 AND status = 'active') as active_alerts
    `, [circleId]);

    res.json({
      circle,
      members: membersResult.rows,
      stats: statsResult.rows[0],
    });
  } catch (error) {
    console.error('Get circle details error:', error);
    res.status(500).json({ error: 'Failed to get circle details' });
  }
});

// Update circle (rename / care recipient name)
router.put('/circles/:circleId', adminAuthMiddleware, requirePermission('canManageCircles'), async (req, res) => {
  try {
    const { circleId } = req.params;
    const { name, care_recipient_name } = req.body;
    if (!name && !care_recipient_name) return res.status(400).json({ error: 'Nothing to update' });

    const fields = [];
    const params = [];
    if (name) { fields.push(`name = $${params.length + 1}`); params.push(name.trim()); }
    if (care_recipient_name) { fields.push(`care_recipient_name = $${params.length + 1}`); params.push(care_recipient_name.trim()); }
    params.push(circleId);

    const result = await db.query(
      `UPDATE care_circles SET ${fields.join(', ')} WHERE id = $${params.length} RETURNING *`,
      params
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Circle not found' });
    res.json({ circle: result.rows[0] });
  } catch (error) {
    console.error('Update circle error:', error);
    res.status(500).json({ error: 'Failed to update circle' });
  }
});

// Deactivate circle
router.post('/circles/:circleId/deactivate', adminAuthMiddleware, requirePermission('canManageCircles'), adminActionLimiter, async (req, res) => {
  try {
    const { circleId } = req.params;
    const result = await db.query(
      'UPDATE care_circles SET is_active = false WHERE id = $1 RETURNING *',
      [circleId]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Circle not found' });
    res.json({ circle: result.rows[0] });
  } catch (error) {
    console.error('Deactivate circle error:', error);
    res.status(500).json({ error: 'Failed to deactivate circle' });
  }
});

// Activate circle
router.post('/circles/:circleId/activate', adminAuthMiddleware, requirePermission('canManageCircles'), async (req, res) => {
  try {
    const { circleId } = req.params;
    const result = await db.query(
      'UPDATE care_circles SET is_active = true WHERE id = $1 RETURNING *',
      [circleId]
    );
    if (result.rows.length === 0) return res.status(404).json({ error: 'Circle not found' });
    res.json({ circle: result.rows[0] });
  } catch (error) {
    console.error('Activate circle error:', error);
    res.status(500).json({ error: 'Failed to activate circle' });
  }
});

// Remove circle member (admin)
router.delete('/circles/:circleId/members/:memberId', adminAuthMiddleware, requirePermission('canManageCircles'), adminActionLimiter, async (req, res) => {
  try {
    const { circleId, memberId } = req.params;
    const existing = await db.query(
      'SELECT role FROM circle_members WHERE id = $1 AND circle_id = $2',
      [memberId, circleId]
    );
    if (existing.rows.length === 0) return res.status(404).json({ error: 'Member not found' });
    if (existing.rows[0].role === 'owner') return res.status(400).json({ error: 'Cannot remove the circle owner' });

    await db.query('DELETE FROM circle_members WHERE id = $1 AND circle_id = $2', [memberId, circleId]);
    res.json({ success: true });
  } catch (error) {
    console.error('Remove circle member error:', error);
    res.status(500).json({ error: 'Failed to remove member' });
  }
});

// ============================================================================
// System Metrics Routes
// ============================================================================

// Get dashboard metrics
router.get('/metrics/dashboard', adminAuthMiddleware, requirePermission('canViewMetrics'), async (req, res) => {
  try {
    const [users, circles, activity, alerts] = await Promise.all([
      // User stats
      db.query(`
        SELECT
          COUNT(*) as total,
          COUNT(*) FILTER (WHERE is_active = true AND suspended_at IS NULL) as active,
          COUNT(*) FILTER (WHERE last_login_at > NOW() - INTERVAL '7 days') as active_last_week,
          COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '30 days') as new_last_month
        FROM users
      `),
      // Circle stats
      db.query(`
        SELECT
          COUNT(*) as total,
          COUNT(*) FILTER (WHERE is_active = true) as active,
          AVG((SELECT COUNT(*) FROM circle_members WHERE circle_id = cc.id)) as avg_members
        FROM care_circles cc
      `),
      // Activity stats (last 24h)
      db.query(`
        SELECT
          COUNT(*) as total_activities,
          COUNT(DISTINCT circle_id) as active_circles
        FROM activity_logs
        WHERE recorded_at > NOW() - INTERVAL '24 hours'
      `),
      // Alert stats
      db.query(`
        SELECT
          COUNT(*) FILTER (WHERE status = 'active') as active,
          COUNT(*) FILTER (WHERE severity = 'critical' AND status = 'active') as critical,
          COUNT(*) FILTER (WHERE severity = 'high' AND status = 'active') as high
        FROM caregiver_alerts
      `),
    ]);

    res.json({
      users: users.rows[0],
      circles: circles.rows[0],
      activity: activity.rows[0],
      alerts: alerts.rows[0],
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Get dashboard metrics error:', error);
    res.status(500).json({ error: 'Failed to get metrics' });
  }
});

// Get detailed metrics
router.get('/metrics/detailed', adminAuthMiddleware, requirePermission('canViewMetrics'), async (req, res) => {
  try {
    const { days = 30 } = req.query;
    const sinceDate = new Date();
    sinceDate.setDate(sinceDate.getDate() - parseInt(days));

    // Daily user signups
    const signupsResult = await db.query(`
      SELECT DATE(created_at) as date, COUNT(*) as count
      FROM users
      WHERE created_at >= $1
      GROUP BY DATE(created_at)
      ORDER BY date
    `, [sinceDate]);

    // Daily active users
    const dauResult = await db.query(`
      SELECT DATE(recorded_at) as date, COUNT(DISTINCT circle_id) as count
      FROM activity_logs
      WHERE recorded_at >= $1
      GROUP BY DATE(recorded_at)
      ORDER BY date
    `, [sinceDate]);

    // Alerts by type
    const alertsResult = await db.query(`
      SELECT alert_type, COUNT(*) as count
      FROM caregiver_alerts
      WHERE created_at >= $1
      GROUP BY alert_type
    `, [sinceDate]);

    // Medication adherence average
    const adherenceResult = await db.query(`
      SELECT
        COUNT(*) FILTER (WHERE status = 'taken') as taken,
        COUNT(*) as total
      FROM medication_doses
      WHERE scheduled_time >= $1
    `, [sinceDate]);

    const adherence = adherenceResult.rows[0];
    const adherenceRate = adherence.total > 0
      ? Math.round((parseInt(adherence.taken) / parseInt(adherence.total)) * 100)
      : 0;

    res.json({
      signups: signupsResult.rows,
      dailyActiveUsers: dauResult.rows,
      alertsByType: alertsResult.rows,
      medicationAdherence: {
        ...adherence,
        rate: adherenceRate,
      },
      period: { days: parseInt(days), since: sinceDate },
    });
  } catch (error) {
    console.error('Get detailed metrics error:', error);
    res.status(500).json({ error: 'Failed to get detailed metrics' });
  }
});

// ============================================================================
// Audit Logs Routes
// ============================================================================

// Audit log retention: delete entries older than 1 year on startup and daily
const AUDIT_RETENTION_DAYS = 365;

async function cleanupOldAuditLogs() {
  try {
    const cutoff = new Date(Date.now() - AUDIT_RETENTION_DAYS * 24 * 60 * 60 * 1000).toISOString();
    const r1 = await db.query('DELETE FROM audit_logs WHERE created_at < $1', [cutoff]);
    const r2 = await db.query('DELETE FROM admin_audit_logs WHERE created_at < $1', [cutoff]);
    const total = (r1.rowCount || 0) + (r2.rowCount || 0);
    if (total > 0) {
      console.log(`[AuditRetention] Cleaned up ${total} audit logs older than ${AUDIT_RETENTION_DAYS} days`);
    }
  } catch (err) {
    console.error('[AuditRetention] Cleanup failed:', err.message);
  }
}

// Run cleanup on startup and every 24 hours
cleanupOldAuditLogs();
setInterval(cleanupOldAuditLogs, 24 * 60 * 60 * 1000);

// Get audit logs
router.get('/audit-logs', adminAuthMiddleware, requirePermission('canViewAuditLogs'), async (req, res) => {
  try {
    const { page = 1, limit = 100, action, userId, circleId } = req.query;
    const safeLimit = Math.min(parseInt(limit) || 100, 500);
    const offset = (parseInt(page) - 1) * safeLimit;

    let query = 'SELECT * FROM audit_logs WHERE 1=1';
    const params = [];

    if (action) {
      params.push(action);
      query += ` AND action = $${params.length}`;
    }

    if (userId) {
      params.push(userId);
      query += ` AND user_id = $${params.length}`;
    }

    if (circleId) {
      params.push(circleId);
      query += ` AND circle_id = $${params.length}`;
    }

    query += ' ORDER BY created_at DESC';
    query += ` LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    params.push(safeLimit, offset);

    const result = await db.query(query, params);

    res.json({
      logs: result.rows,
      pagination: {
        page: parseInt(page),
        limit: safeLimit,
      },
    });
  } catch (error) {
    console.error('Get audit logs error:', error);
    res.status(500).json({ error: 'Failed to get audit logs' });
  }
});

// Get admin audit logs
router.get('/admin-audit-logs', adminAuthMiddleware, requirePermission('canViewAuditLogs'), async (req, res) => {
  try {
    const { page = 1, limit = 100, action, adminId } = req.query;
    const safeLimit = Math.min(parseInt(limit) || 100, 500);
    const offset = (parseInt(page) - 1) * safeLimit;

    let query = 'SELECT * FROM admin_audit_logs WHERE 1=1';
    const params = [];

    if (action) {
      params.push(action);
      query += ` AND action = $${params.length}`;
    }

    if (adminId) {
      params.push(adminId);
      query += ` AND admin_id = $${params.length}`;
    }

    query += ' ORDER BY created_at DESC';
    query += ` LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    params.push(safeLimit, offset);

    const result = await db.query(query, params);

    res.json({
      logs: result.rows,
      pagination: {
        page: parseInt(page),
        limit: safeLimit,
      },
    });
  } catch (error) {
    console.error('Get admin audit logs error:', error);
    res.status(500).json({ error: 'Failed to get admin audit logs' });
  }
});

// ============================================================================
// Feature Flags Routes
// ============================================================================

// Maps a userId to a deterministic bucket 0-99 for rollout_percentage enforcement
function userRolloutBucket(userId) {
  let hash = 5381;
  for (let i = 0; i < userId.length; i++) {
    hash = ((hash << 5) + hash) + userId.charCodeAt(i);
    hash = hash & hash;
  }
  return Math.abs(hash) % 100;
}

// Evaluate a single flag for a given userId/circleId
function evaluateFlag(flag, userId, circleId) {
  if (!flag.is_enabled) return false;
  if (flag.enabled_for_all) return true;

  const userIds = Array.isArray(flag.enabled_user_ids) ? flag.enabled_user_ids : [];
  const circleIds = Array.isArray(flag.enabled_circle_ids) ? flag.enabled_circle_ids : [];

  if (userId && userIds.includes(userId)) return true;
  if (circleId && circleIds.includes(circleId)) return true;

  if (flag.rollout_percentage > 0 && userId) {
    return userRolloutBucket(userId) < flag.rollout_percentage;
  }

  return false;
}

// List feature flags
router.get('/feature-flags', adminAuthMiddleware, async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM feature_flags ORDER BY name');
    res.json({ flags: result.rows });
  } catch (error) {
    console.error('List feature flags error:', error);
    res.status(500).json({ error: 'Failed to list feature flags' });
  }
});

// Evaluate feature flags for a user — used by mobile app and portals
router.post('/feature-flags/evaluate', adminAuthMiddleware, async (req, res) => {
  try {
    const { userId, circleId } = req.body;
    if (!userId) {
      return res.status(400).json({ error: 'userId is required' });
    }

    const result = await db.query('SELECT * FROM feature_flags ORDER BY name');
    const evaluation = {};
    for (const flag of result.rows) {
      evaluation[flag.name] = evaluateFlag(flag, userId, circleId);
    }

    res.json({ flags: evaluation });
  } catch (error) {
    console.error('Evaluate feature flags error:', error);
    res.status(500).json({ error: 'Failed to evaluate feature flags' });
  }
});

// Update feature flag
router.put('/feature-flags/:flagId', adminAuthMiddleware, requirePermission('canManageFeatureFlags'), validate(updateFeatureFlagSchema), async (req, res) => {
  try {
    const { flagId } = req.params;
    const { is_enabled, enabled_for_all, rollout_percentage, enabled_user_ids, enabled_circle_ids } = req.body;

    const oldResult = await db.query('SELECT * FROM feature_flags WHERE id = $1', [flagId]);
    if (oldResult.rows.length === 0) {
      return res.status(404).json({ error: 'Feature flag not found' });
    }

    const result = await db.query(`
      UPDATE feature_flags SET
        is_enabled = COALESCE($1, is_enabled),
        enabled_for_all = COALESCE($2, enabled_for_all),
        rollout_percentage = COALESCE($3, rollout_percentage),
        enabled_user_ids = COALESCE($4, enabled_user_ids),
        enabled_circle_ids = COALESCE($5, enabled_circle_ids)
      WHERE id = $6
      RETURNING *
    `, [is_enabled, enabled_for_all, rollout_percentage, enabled_user_ids, enabled_circle_ids, flagId]);

    await logAdminAction(req.admin.id, req.admin.email, 'update_feature_flag', 'feature_flag', flagId, oldResult.rows[0], result.rows[0], req);

    res.json({ success: true, flag: result.rows[0] });
  } catch (error) {
    console.error('Update feature flag error:', error);
    res.status(500).json({ error: 'Failed to update feature flag' });
  }
});

// Create feature flag
router.post('/feature-flags', adminAuthMiddleware, requirePermission('canManageFeatureFlags'), validate(createFeatureFlagSchema), async (req, res) => {
  try {
    const { name, description, is_enabled, enabled_for_all } = req.body;

    if (!name) {
      return res.status(400).json({ error: 'Name is required' });
    }

    const result = await db.query(`
      INSERT INTO feature_flags (name, description, is_enabled, enabled_for_all, created_by)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING *
    `, [name, description, is_enabled || false, enabled_for_all || false, req.admin.id]);

    await logAdminAction(req.admin.id, req.admin.email, 'create_feature_flag', 'feature_flag', result.rows[0].id, null, result.rows[0], req);

    res.json({ success: true, flag: result.rows[0] });
  } catch (error) {
    console.error('Create feature flag error:', error);
    res.status(500).json({ error: 'Failed to create feature flag' });
  }
});

// Delete feature flag
router.delete('/feature-flags/:flagId', adminAuthMiddleware, requirePermission('canManageFeatureFlags'), adminActionLimiter, async (req, res) => {
  try {
    const { flagId } = req.params;

    const existing = await db.query('SELECT * FROM feature_flags WHERE id = $1', [flagId]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Feature flag not found' });
    }

    await db.query('DELETE FROM feature_flags WHERE id = $1', [flagId]);

    await logAdminAction(req.admin.id, req.admin.email, 'delete_feature_flag', 'feature_flag', flagId, existing.rows[0], null, req);

    res.json({ success: true });
  } catch (error) {
    console.error('Delete feature flag error:', error);
    res.status(500).json({ error: 'Failed to delete feature flag' });
  }
});

// ============================================================================
// System Settings Routes
// ============================================================================

// Get all settings
router.get('/settings', adminAuthMiddleware, async (req, res) => {
  try {
    const result = await db.query('SELECT * FROM system_settings ORDER BY category, key');

    // Group by category
    const settings = {};
    result.rows.forEach(row => {
      if (!settings[row.category]) {
        settings[row.category] = [];
      }
      settings[row.category].push(row);
    });

    res.json({ settings });
  } catch (error) {
    console.error('Get settings error:', error);
    res.status(500).json({ error: 'Failed to get settings' });
  }
});

// Update setting
router.put('/settings/:key', adminAuthMiddleware, requirePermission('canManageSettings'), validate(updateSettingSchema), async (req, res) => {
  try {
    const { key } = req.params;
    const { value } = req.body;

    if (value === undefined || value === null) {
      return res.status(400).json({ error: 'Value is required' });
    }

    const oldResult = await db.query('SELECT * FROM system_settings WHERE key = $1', [key]);
    if (oldResult.rows.length === 0) {
      return res.status(404).json({ error: 'Setting not found' });
    }

    // Validate value type matches existing setting type
    const existingValue = oldResult.rows[0].value;
    if (existingValue !== null) {
      try {
        const parsed = JSON.parse(existingValue);
        const existingType = typeof parsed;
        const newType = typeof value;
        if (existingType !== 'object' && existingType !== newType) {
          return res.status(400).json({ error: `Setting expects type '${existingType}', got '${newType}'` });
        }
      } catch {
        // Existing value not valid JSON, accept any type
      }
    }

    const result = await db.query(
      'UPDATE system_settings SET value = $1, updated_by = $2 WHERE key = $3 RETURNING *',
      [JSON.stringify(value), req.admin.id, key]
    );

    await logAdminAction(req.admin.id, req.admin.email, 'update_setting', 'setting', oldResult.rows[0].id, oldResult.rows[0], result.rows[0], req);

    res.json({ success: true, setting: result.rows[0] });
  } catch (error) {
    console.error('Update setting error:', error);
    res.status(500).json({ error: 'Failed to update setting' });
  }
});

// ============================================================================
// Notification Routes
// ============================================================================

// Send notification to users
router.post('/notifications/send', adminAuthMiddleware, requirePermission('canSendNotifications'), adminActionLimiter, async (req, res) => {
  try {
    const { recipient_type, recipient_id, notification_type, title, message, priority, scheduled_at } = req.body;

    if (!title || !message || !notification_type) {
      return res.status(400).json({ error: 'Title, message, and notification_type are required' });
    }

    const result = await db.query(`
      INSERT INTO notification_queue (recipient_type, recipient_id, notification_type, title, message, priority, scheduled_at, created_by)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING *
    `, [recipient_type || 'all', recipient_id, notification_type, title, message, priority || 'normal', scheduled_at, req.admin.id]);

    await logAdminAction(req.admin.id, req.admin.email, 'send_notification', 'notification', result.rows[0].id, null, result.rows[0], req);

    res.json({ success: true, notification: result.rows[0] });
  } catch (error) {
    console.error('Send notification error:', error);
    res.status(500).json({ error: 'Failed to send notification' });
  }
});

// ============================================================================
// AI Usage Analytics Routes
// ============================================================================

// Get AI usage summary
router.get('/ai-usage/summary', adminAuthMiddleware, requirePermission('canViewMetrics'), async (req, res) => {
  try {
    const { days = 30 } = req.query;
    const sinceDate = new Date();
    sinceDate.setDate(sinceDate.getDate() - parseInt(days));

    const [summary, byModel, byType, dailyUsage] = await Promise.all([
      // Overall summary
      db.query(`
        SELECT
          COUNT(*) as total_requests,
          SUM(prompt_tokens) as total_prompt_tokens,
          SUM(completion_tokens) as total_completion_tokens,
          SUM(total_tokens) as total_tokens,
          SUM(estimated_cost_usd) as total_cost,
          AVG(latency_ms) as avg_latency,
          COUNT(*) FILTER (WHERE success = true) as successful_requests,
          COUNT(*) FILTER (WHERE success = false) as failed_requests
        FROM ai_usage_logs
        WHERE created_at >= $1
      `, [sinceDate]),

      // Usage by model
      db.query(`
        SELECT
          model,
          COUNT(*) as requests,
          SUM(total_tokens) as tokens,
          SUM(estimated_cost_usd) as cost,
          AVG(latency_ms) as avg_latency
        FROM ai_usage_logs
        WHERE created_at >= $1
        GROUP BY model
        ORDER BY requests DESC
      `, [sinceDate]),

      // Usage by type
      db.query(`
        SELECT
          request_type,
          COUNT(*) as requests,
          SUM(total_tokens) as tokens,
          SUM(estimated_cost_usd) as cost,
          AVG(latency_ms) as avg_latency
        FROM ai_usage_logs
        WHERE created_at >= $1
        GROUP BY request_type
        ORDER BY requests DESC
      `, [sinceDate]),

      // Daily usage trend
      db.query(`
        SELECT
          DATE(created_at) as date,
          COUNT(*) as requests,
          SUM(total_tokens) as tokens,
          SUM(estimated_cost_usd) as cost
        FROM ai_usage_logs
        WHERE created_at >= $1
        GROUP BY DATE(created_at)
        ORDER BY date
      `, [sinceDate]),
    ]);

    const summaryData = summary.rows[0];
    const successRate = summaryData.total_requests > 0
      ? ((parseInt(summaryData.successful_requests) / parseInt(summaryData.total_requests)) * 100).toFixed(1)
      : 0;

    res.json({
      summary: {
        ...summaryData,
        success_rate: successRate,
      },
      byModel: byModel.rows,
      byType: byType.rows,
      dailyUsage: dailyUsage.rows,
      period: { days: parseInt(days), since: sinceDate },
    });
  } catch (error) {
    console.error('Get AI usage summary error:', error);
    res.status(500).json({ error: 'Failed to get AI usage summary' });
  }
});

// Get AI usage logs (detailed)
router.get('/ai-usage/logs', adminAuthMiddleware, requirePermission('canViewMetrics'), async (req, res) => {
  try {
    const { page = 1, limit = 100, request_type, model, success } = req.query;
    const safeLimit = Math.min(parseInt(limit) || 100, 500);
    const offset = (parseInt(page) - 1) * safeLimit;

    let query = `
      SELECT aul.*, u.name as user_name, cc.name as circle_name
      FROM ai_usage_logs aul
      LEFT JOIN users u ON aul.user_id = u.id
      LEFT JOIN care_circles cc ON aul.circle_id = cc.id
      WHERE 1=1
    `;
    const params = [];

    if (request_type) {
      params.push(request_type);
      query += ` AND aul.request_type = $${params.length}`;
    }

    if (model) {
      params.push(model);
      query += ` AND aul.model = $${params.length}`;
    }

    if (success !== undefined) {
      params.push(success === 'true');
      query += ` AND aul.success = $${params.length}`;
    }

    query += ' ORDER BY aul.created_at DESC';
    query += ` LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    params.push(safeLimit, offset);

    const result = await db.query(query, params);

    res.json({
      logs: result.rows,
      pagination: {
        page: parseInt(page),
        limit: safeLimit,
      },
    });
  } catch (error) {
    console.error('Get AI usage logs error:', error);
    res.status(500).json({ error: 'Failed to get AI usage logs' });
  }
});

// ============================================================================
// Health Alerts Dashboard Routes
// ============================================================================

// Acknowledge a health alert (admin panel action)
router.post('/health-alerts/:alertId/acknowledge', adminAuthMiddleware, requirePermission('canManageUsers'), adminActionLimiter, async (req, res) => {
  try {
    const { alertId } = req.params;

    const existing = await db.query('SELECT id, status FROM caregiver_alerts WHERE id = $1', [alertId]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Alert not found' });
    }
    if (existing.rows[0].status !== 'active') {
      return res.status(400).json({ error: `Alert is already ${existing.rows[0].status}` });
    }

    const result = await db.query(
      `UPDATE caregiver_alerts
       SET status = 'acknowledged', acknowledged_at = CURRENT_TIMESTAMP
       WHERE id = $1
       RETURNING *`,
      [alertId]
    );

    await logAdminAction(req.admin.id, req.admin.email, 'acknowledge_alert', 'alert', alertId, { status: 'active' }, { status: 'acknowledged' }, req);

    res.json({ success: true, alert: result.rows[0] });
  } catch (error) {
    console.error('Acknowledge alert error:', error);
    res.status(500).json({ error: 'Failed to acknowledge alert' });
  }
});

// Resolve a health alert (admin panel action)
router.post('/health-alerts/:alertId/resolve', adminAuthMiddleware, requirePermission('canManageUsers'), adminActionLimiter, async (req, res) => {
  try {
    const { alertId } = req.params;

    const existing = await db.query('SELECT id, status FROM caregiver_alerts WHERE id = $1', [alertId]);
    if (existing.rows.length === 0) {
      return res.status(404).json({ error: 'Alert not found' });
    }
    if (existing.rows[0].status === 'resolved') {
      return res.status(400).json({ error: 'Alert is already resolved' });
    }

    const result = await db.query(
      `UPDATE caregiver_alerts
       SET status = 'resolved', resolved_at = CURRENT_TIMESTAMP
       WHERE id = $1
       RETURNING *`,
      [alertId]
    );

    await logAdminAction(req.admin.id, req.admin.email, 'resolve_alert', 'alert', alertId, { status: existing.rows[0].status }, { status: 'resolved' }, req);

    res.json({ success: true, alert: result.rows[0] });
  } catch (error) {
    console.error('Resolve alert error:', error);
    res.status(500).json({ error: 'Failed to resolve alert' });
  }
});

// Get health alerts overview
router.get('/health-alerts/overview', adminAuthMiddleware, requirePermission('canViewMetrics'), async (req, res) => {
  try {
    const [summary, bySeverity, byType, recentAlerts, topCircles] = await Promise.all([
      // Overall summary
      db.query(`
        SELECT
          COUNT(*) as total_alerts,
          COUNT(*) FILTER (WHERE status = 'active') as active_alerts,
          COUNT(*) FILTER (WHERE status = 'acknowledged') as acknowledged_alerts,
          COUNT(*) FILTER (WHERE status = 'resolved') as resolved_alerts,
          COUNT(*) FILTER (WHERE severity = 'critical' AND status = 'active') as critical_active,
          COUNT(*) FILTER (WHERE severity = 'high' AND status = 'active') as high_active,
          COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '24 hours') as alerts_today,
          COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '7 days') as alerts_this_week
        FROM caregiver_alerts
      `),

      // Alerts by severity
      db.query(`
        SELECT
          severity,
          COUNT(*) as total,
          COUNT(*) FILTER (WHERE status = 'active') as active
        FROM caregiver_alerts
        GROUP BY severity
        ORDER BY
          CASE severity
            WHEN 'critical' THEN 1
            WHEN 'high' THEN 2
            WHEN 'medium' THEN 3
            WHEN 'low' THEN 4
          END
      `),

      // Alerts by type
      db.query(`
        SELECT
          alert_type,
          COUNT(*) as total,
          COUNT(*) FILTER (WHERE status = 'active') as active
        FROM caregiver_alerts
        GROUP BY alert_type
        ORDER BY total DESC
      `),

      // Recent critical/high alerts
      db.query(`
        SELECT ca.*, cc.name as circle_name, cc.care_recipient_name
        FROM caregiver_alerts ca
        JOIN care_circles cc ON ca.circle_id = cc.id
        WHERE ca.severity IN ('critical', 'high') AND ca.status = 'active'
        ORDER BY ca.created_at DESC
        LIMIT 20
      `),

      // Circles with most alerts
      db.query(`
        SELECT
          cc.id,
          cc.name,
          cc.care_recipient_name,
          COUNT(*) as total_alerts,
          COUNT(*) FILTER (WHERE ca.status = 'active') as active_alerts
        FROM care_circles cc
        JOIN caregiver_alerts ca ON cc.id = ca.circle_id
        GROUP BY cc.id
        ORDER BY active_alerts DESC, total_alerts DESC
        LIMIT 10
      `),
    ]);

    res.json({
      summary: summary.rows[0],
      bySeverity: bySeverity.rows,
      byType: byType.rows,
      recentAlerts: recentAlerts.rows,
      topCircles: topCircles.rows,
    });
  } catch (error) {
    console.error('Get health alerts overview error:', error);
    res.status(500).json({ error: 'Failed to get health alerts overview' });
  }
});

// Get health alerts list
router.get('/health-alerts', adminAuthMiddleware, requirePermission('canViewMetrics'), async (req, res) => {
  try {
    const { page = 1, limit = 50, status, severity, alert_type, circle_id } = req.query;
    const safeLimit = Math.min(parseInt(limit) || 50, 500);
    const offset = (parseInt(page) - 1) * safeLimit;

    let query = `
      SELECT ca.*, cc.name as circle_name, cc.care_recipient_name,
             u.name as acknowledged_by_name
      FROM caregiver_alerts ca
      JOIN care_circles cc ON ca.circle_id = cc.id
      LEFT JOIN users u ON ca.acknowledged_by = u.id
      WHERE 1=1
    `;
    const params = [];

    if (status) {
      params.push(status);
      query += ` AND ca.status = $${params.length}`;
    }

    if (severity) {
      params.push(severity);
      query += ` AND ca.severity = $${params.length}`;
    }

    if (alert_type) {
      params.push(alert_type);
      query += ` AND ca.alert_type = $${params.length}`;
    }

    if (circle_id) {
      params.push(circle_id);
      query += ` AND ca.circle_id = $${params.length}`;
    }

    query += ' ORDER BY ca.created_at DESC';
    query += ` LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    params.push(safeLimit, offset);

    const result = await db.query(query, params);

    // Get total count
    let countQuery = 'SELECT COUNT(*) FROM caregiver_alerts ca WHERE 1=1';
    const countParams = [];
    if (status) {
      countParams.push(status);
      countQuery += ` AND ca.status = $${countParams.length}`;
    }
    if (severity) {
      countParams.push(severity);
      countQuery += ` AND ca.severity = $${countParams.length}`;
    }
    if (alert_type) {
      countParams.push(alert_type);
      countQuery += ` AND ca.alert_type = $${countParams.length}`;
    }
    if (circle_id) {
      countParams.push(circle_id);
      countQuery += ` AND ca.circle_id = $${countParams.length}`;
    }
    const countResult = await db.query(countQuery, countParams);
    const total = parseInt(countResult.rows[0].count);

    res.json({
      alerts: result.rows,
      pagination: {
        page: parseInt(page),
        limit: safeLimit,
        total,
        pages: Math.ceil(total / safeLimit),
      },
    });
  } catch (error) {
    console.error('Get health alerts error:', error);
    res.status(500).json({ error: 'Failed to get health alerts' });
  }
});

// Get health data trends
router.get('/health-alerts/trends', adminAuthMiddleware, requirePermission('canViewMetrics'), async (req, res) => {
  try {
    const { days = 30 } = req.query;
    const sinceDate = new Date();
    sinceDate.setDate(sinceDate.getDate() - parseInt(days));

    const [dailyAlerts, healthMetrics] = await Promise.all([
      // Daily alert counts
      db.query(`
        SELECT
          DATE(created_at) as date,
          COUNT(*) as total,
          COUNT(*) FILTER (WHERE severity = 'critical') as critical,
          COUNT(*) FILTER (WHERE severity = 'high') as high,
          COUNT(*) FILTER (WHERE severity = 'medium') as medium,
          COUNT(*) FILTER (WHERE severity = 'low') as low
        FROM caregiver_alerts
        WHERE created_at >= $1
        GROUP BY DATE(created_at)
        ORDER BY date
      `, [sinceDate]),

      // Health data summary (heart rate, blood pressure, etc.)
      db.query(`
        SELECT
          data_type,
          COUNT(*) as readings,
          AVG(CAST(value->>'value' AS NUMERIC)) as avg_value,
          MIN(CAST(value->>'value' AS NUMERIC)) as min_value,
          MAX(CAST(value->>'value' AS NUMERIC)) as max_value
        FROM health_data
        WHERE measured_at >= $1
        GROUP BY data_type
      `, [sinceDate]),
    ]);

    res.json({
      dailyAlerts: dailyAlerts.rows,
      healthMetrics: healthMetrics.rows,
      period: { days: parseInt(days), since: sinceDate },
    });
  } catch (error) {
    console.error('Get health trends error:', error);
    res.status(500).json({ error: 'Failed to get health trends' });
  }
});

// ============================================================================
// Medication Reports Routes
// ============================================================================

// Get medication overview
router.get('/medications/overview', adminAuthMiddleware, requirePermission('canViewMetrics'), async (req, res) => {
  try {
    const { days = 30, circleId } = req.query;
    const sinceDate = new Date();
    sinceDate.setDate(sinceDate.getDate() - parseInt(days));

    const summaryParams = [sinceDate];
    const summaryFilter = circleId ? ` AND circle_id = $${summaryParams.push(circleId)}` : '';
    const joinParams = [sinceDate];
    const joinFilter = circleId ? ` AND md.circle_id = $${joinParams.push(circleId)}` : '';

    const [summary, adherenceByCircle, topMedications, missedDoses] = await Promise.all([
      // Overall adherence summary
      db.query(`
        SELECT
          COUNT(*) as total_doses,
          COUNT(*) FILTER (WHERE status = 'taken') as taken,
          COUNT(*) FILTER (WHERE status = 'missed') as missed,
          COUNT(*) FILTER (WHERE status = 'skipped') as skipped,
          COUNT(*) FILTER (WHERE status = 'pending') as pending,
          COUNT(DISTINCT medication_id) as unique_medications,
          COUNT(DISTINCT circle_id) as circles_with_medications
        FROM medication_doses
        WHERE scheduled_time >= $1${summaryFilter}
      `, summaryParams),

      // Adherence by circle
      db.query(`
        SELECT
          cc.id,
          cc.name,
          cc.care_recipient_name,
          COUNT(*) as total_doses,
          COUNT(*) FILTER (WHERE md.status = 'taken') as taken,
          COUNT(*) FILTER (WHERE md.status = 'missed') as missed,
          ROUND(
            (COUNT(*) FILTER (WHERE md.status = 'taken')::NUMERIC /
             NULLIF(COUNT(*) FILTER (WHERE md.status != 'pending'), 0) * 100), 1
          ) as adherence_rate
        FROM care_circles cc
        JOIN medication_doses md ON cc.id = md.circle_id
        WHERE md.scheduled_time >= $1${joinFilter}
        GROUP BY cc.id
        ORDER BY adherence_rate ASC NULLS LAST
        LIMIT 20
      `, joinParams),

      // Most prescribed medications
      db.query(`
        SELECT
          vm.name,
          vm.dosage,
          COUNT(DISTINCT vm.circle_id) as circles_using,
          COUNT(md.id) as total_doses,
          ROUND(
            (COUNT(*) FILTER (WHERE md.status = 'taken')::NUMERIC /
             NULLIF(COUNT(*) FILTER (WHERE md.status != 'pending'), 0) * 100), 1
          ) as adherence_rate
        FROM vault_medications vm
        LEFT JOIN medication_doses md ON vm.id = md.medication_id AND md.scheduled_time >= $1${joinFilter}
        GROUP BY vm.name, vm.dosage
        ORDER BY circles_using DESC
        LIMIT 15
      `, joinParams),

      // Recent missed doses with details
      db.query(`
        SELECT
          md.*,
          vm.name as medication_name,
          vm.dosage,
          cc.name as circle_name,
          cc.care_recipient_name
        FROM medication_doses md
        JOIN vault_medications vm ON md.medication_id = vm.id
        JOIN care_circles cc ON md.circle_id = cc.id
        WHERE md.status = 'missed' AND md.scheduled_time >= $1${joinFilter}
        ORDER BY md.scheduled_time DESC
        LIMIT 50
      `, joinParams),
    ]);

    const summaryData = summary.rows[0];
    const completedDoses = parseInt(summaryData.taken) + parseInt(summaryData.missed) + parseInt(summaryData.skipped);
    const adherenceRate = completedDoses > 0
      ? ((parseInt(summaryData.taken) / completedDoses) * 100).toFixed(1)
      : 0;

    res.json({
      summary: {
        ...summaryData,
        adherence_rate: adherenceRate,
      },
      adherenceByCircle: adherenceByCircle.rows,
      topMedications: topMedications.rows,
      missedDoses: missedDoses.rows,
      period: { days: parseInt(days), since: sinceDate },
    });
  } catch (error) {
    console.error('Get medication overview error:', error);
    res.status(500).json({ error: 'Failed to get medication overview' });
  }
});

// Get medication adherence trends
router.get('/medications/trends', adminAuthMiddleware, requirePermission('canViewMetrics'), async (req, res) => {
  try {
    const { days = 30, circleId } = req.query;
    const sinceDate = new Date();
    sinceDate.setDate(sinceDate.getDate() - parseInt(days));

    const trendParams = [sinceDate];
    const trendFilter = circleId ? ` AND circle_id = $${trendParams.push(circleId)}` : '';

    const [dailyAdherence, hourlyPattern] = await Promise.all([
      // Daily adherence trend
      db.query(`
        SELECT
          DATE(scheduled_time) as date,
          COUNT(*) as total,
          COUNT(*) FILTER (WHERE status = 'taken') as taken,
          COUNT(*) FILTER (WHERE status = 'missed') as missed,
          ROUND(
            (COUNT(*) FILTER (WHERE status = 'taken')::NUMERIC /
             NULLIF(COUNT(*) FILTER (WHERE status != 'pending'), 0) * 100), 1
          ) as adherence_rate
        FROM medication_doses
        WHERE scheduled_time >= $1${trendFilter}
        GROUP BY DATE(scheduled_time)
        ORDER BY date
      `, trendParams),

      // Hourly pattern (which hours have most missed doses)
      db.query(`
        SELECT
          EXTRACT(HOUR FROM scheduled_time) as hour,
          COUNT(*) as total,
          COUNT(*) FILTER (WHERE status = 'taken') as taken,
          COUNT(*) FILTER (WHERE status = 'missed') as missed
        FROM medication_doses
        WHERE scheduled_time >= $1${trendFilter}
        GROUP BY EXTRACT(HOUR FROM scheduled_time)
        ORDER BY hour
      `, trendParams),
    ]);

    res.json({
      dailyAdherence: dailyAdherence.rows,
      hourlyPattern: hourlyPattern.rows,
      period: { days: parseInt(days), since: sinceDate },
    });
  } catch (error) {
    console.error('Get medication trends error:', error);
    res.status(500).json({ error: 'Failed to get medication trends' });
  }
});

// Get medication list for admin
router.get('/medications', adminAuthMiddleware, requirePermission('canViewMetrics'), async (req, res) => {
  try {
    const { page = 1, limit = 50, circle_id, search } = req.query;
    const safeLimit = Math.min(parseInt(limit) || 50, 500);
    const offset = (parseInt(page) - 1) * safeLimit;

    let query = `
      SELECT
        vm.*,
        cc.name as circle_name,
        cc.care_recipient_name,
        (SELECT COUNT(*) FROM medication_doses WHERE medication_id = vm.id AND status = 'taken') as doses_taken,
        (SELECT COUNT(*) FROM medication_doses WHERE medication_id = vm.id AND status = 'missed') as doses_missed
      FROM vault_medications vm
      JOIN care_circles cc ON vm.circle_id = cc.id
      WHERE 1=1
    `;
    const params = [];

    if (circle_id) {
      params.push(circle_id);
      query += ` AND vm.circle_id = $${params.length}`;
    }

    if (search) {
      params.push(`%${search}%`);
      query += ` AND (vm.name ILIKE $${params.length} OR cc.care_recipient_name ILIKE $${params.length})`;
    }

    query += ' ORDER BY vm.created_at DESC';
    query += ` LIMIT $${params.length + 1} OFFSET $${params.length + 2}`;
    params.push(safeLimit, offset);

    const result = await db.query(query, params);

    res.json({
      medications: result.rows,
      pagination: {
        page: parseInt(page),
        limit: safeLimit,
      },
    });
  } catch (error) {
    console.error('Get medications error:', error);
    res.status(500).json({ error: 'Failed to get medications' });
  }
});

// ============================================================================
// Export
// ============================================================================

module.exports = {
  router,
  adminAuthMiddleware,
  requirePermission,
  ADMIN_ROLE_PERMISSIONS,
};
