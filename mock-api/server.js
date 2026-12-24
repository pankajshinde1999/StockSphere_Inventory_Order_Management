// Mock API for StockSphere — json-server@0.17.4 used as an Express-like module.
// Run: npm run api   (PORT=3000, DELAY=300 by default)
const jsonServer = require('json-server');
const path = require('path');
const fs = require('fs');

const DB_FILE = path.join(__dirname, 'db.json');
const SEED_FILE = path.join(__dirname, 'db.seed.json');
if (!fs.existsSync(DB_FILE) || process.env.RESET_DB === '1') fs.copyFileSync(SEED_FILE, DB_FILE);

const server = jsonServer.create();
const router = jsonServer.router(DB_FILE);
const middlewares = jsonServer.defaults({ static: path.join(__dirname, 'public') });
const PORT = process.env.PORT || 3000;
const DELAY = Number(process.env.DELAY || 300);
const TOKEN_TTL_MS = Number(process.env.TOKEN_TTL_MS || 60 * 60 * 1000); // 1 hour

const ALL_WRITERS = ['ADMIN', 'MANAGER', 'STAFF'];
const MANAGERS = ['ADMIN', 'MANAGER'];

// Permission matrix: resource -> method -> allowed roles (GET is open to every authenticated user unless listed)
const PERMISSIONS = {
  products: { POST: MANAGERS, PUT: MANAGERS, PATCH: MANAGERS, DELETE: ['ADMIN'] },
  categories: { POST: MANAGERS, PUT: MANAGERS, PATCH: MANAGERS, DELETE: ['ADMIN'] },
  suppliers: { POST: ALL_WRITERS, PUT: ALL_WRITERS, PATCH: ALL_WRITERS, DELETE: ['ADMIN'] },
  customers: { POST: ALL_WRITERS, PUT: ALL_WRITERS, PATCH: ALL_WRITERS, DELETE: ['ADMIN'] },
  warehouses: { POST: ['ADMIN'], PUT: ['ADMIN'], PATCH: ['ADMIN'], DELETE: ['ADMIN'] },
  purchaseOrders: { POST: ALL_WRITERS, PUT: ALL_WRITERS, PATCH: ALL_WRITERS, DELETE: ['ADMIN'] },
  salesOrders: { POST: ALL_WRITERS, PUT: ALL_WRITERS, PATCH: ALL_WRITERS, DELETE: ['ADMIN'] },
  stockMovements: { POST: ALL_WRITERS, PUT: [], PATCH: [], DELETE: [] },
  // STAFF may create a stock row when receiving goods into a warehouse that never held the product
  stock: { POST: ALL_WRITERS, PUT: ALL_WRITERS, PATCH: ALL_WRITERS, DELETE: [] },
  users: { GET: ['ADMIN'], POST: ['ADMIN'], PUT: ['ADMIN'], PATCH: ['ADMIN'], DELETE: ['ADMIN'] },
  auditLogs: { GET: MANAGERS, POST: [], PUT: [], PATCH: [], DELETE: [] },
};

const DISCOUNT_LIMITS = { STAFF: 10, MANAGER: 25, ADMIN: 40, VIEWER: 0 };

const PO_TRANSITIONS = {
  DRAFT: ['SUBMITTED', 'CANCELLED'],
  SUBMITTED: ['APPROVED', 'REJECTED', 'CANCELLED'],
  APPROVED: ['PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'],
  PARTIALLY_RECEIVED: ['PARTIALLY_RECEIVED', 'RECEIVED', 'CLOSED'],
  RECEIVED: ['CLOSED'],
  REJECTED: [],
  CLOSED: [],
  CANCELLED: [],
};
const SO_TRANSITIONS = {
  DRAFT: ['CONFIRMED', 'CANCELLED'],
  CONFIRMED: ['PACKED', 'CANCELLED'],
  PACKED: ['DISPATCHED', 'CANCELLED'],
  DISPATCHED: ['DELIVERED'],
  DELIVERED: [],
  CANCELLED: [],
};

// ---- helpers -------------------------------------------------------------
const db = () => router.db;
const encodeToken = (payload) => Buffer.from(JSON.stringify(payload)).toString('base64url');
const decodeToken = (token) => {
  try {
    return JSON.parse(Buffer.from(token, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
};
const segments = (url) => url.split('?')[0].split('/').filter(Boolean);
const resourceOf = (url) => segments(url)[0];
const idOf = (url) => {
  const raw = segments(url)[1];
  return raw === undefined ? null : Number(raw);
};
const withoutPassword = ({ password, ...rest }) => rest;
const round2 = (n) => Math.round(n * 100) / 100;
const fail = (res, status, message, extra = {}) => res.status(status).jsonp({ message, ...extra });

function availableFor(productId, warehouseId) {
  const rows = db().get('stock').filter((s) => s.productId === productId && (warehouseId == null || s.warehouseId === warehouseId)).value();
  return rows.reduce((sum, r) => sum + r.onHand - r.reserved, 0);
}

function lowStockReport() {
  const stock = db().get('stock').value();
  return db()
    .get('products')
    .filter((p) => p.status === 'ACTIVE')
    .map((p) => {
      const rows = stock.filter((s) => s.productId === p.id);
      const available = rows.reduce((sum, r) => sum + r.onHand - r.reserved, 0);
      return { productId: p.id, sku: p.sku, name: p.name, unit: p.unit, reorderLevel: p.reorderLevel, available, shortage: p.reorderLevel - available };
    })
    .filter((r) => r.available < r.reorderLevel)
    .sortBy((r) => -r.shortage)
    .value();
}

function recordLabel(entity, record) {
  if (!record) return '';
  return record.poNumber || record.soNumber || record.sku || record.email || record.name || record.code || `#${record.id}`;
}

// ---- pipeline ------------------------------------------------------------
server.use(middlewares); // logger, static, CORS, no-cache
server.use(jsonServer.bodyParser);
server.use(jsonServer.rewriter(require('./routes.json')));

// Expose total count for clients served without the dev proxy (e.g. a deployed UI)
server.use((req, res, next) => {
  res.header('Access-Control-Expose-Headers', 'X-Total-Count, Link');
  next();
});

// Simulated network latency
server.use((req, res, next) => setTimeout(next, DELAY));

// Simulate a server error: send header x-simulate-error: 500
server.use((req, res, next) => {
  const code = Number(req.headers['x-simulate-error']);
  return code ? fail(res, code, `Simulated ${code} error`) : next();
});

// --- Auth endpoints (public) ---
server.post('/auth/login', (req, res) => {
  const { email, password } = req.body || {};
  if (!email || !password) return fail(res, 400, 'Email and password are required');
  const user = db().get('users').find({ email: String(email).trim().toLowerCase(), password }).value();
  if (!user) return fail(res, 401, 'Invalid email or password');
  if (user.status !== 'ACTIVE') return fail(res, 403, 'Account is inactive. Contact your administrator.');

  const expiresAt = Date.now() + TOKEN_TTL_MS;
  const accessToken = encodeToken({ sub: user.id, role: user.role, exp: expiresAt });
  return res.jsonp({ accessToken, expiresAt, user: withoutPassword(user) });
});

server.get('/health', (req, res) => res.jsonp({ status: 'ok' }));

// --- Auth guard for everything else ---
server.use((req, res, next) => {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  const payload = token && decodeToken(token);
  if (!payload) return fail(res, 401, 'Authentication required');
  if (!payload.exp || payload.exp < Date.now()) return fail(res, 401, 'Session expired');

  const user = db().get('users').find({ id: payload.sub }).value();
  if (!user || user.status !== 'ACTIVE') return fail(res, 401, 'User not found or inactive');
  req.user = withoutPassword(user);
  next();
});

server.get('/auth/me', (req, res) => res.jsonp(req.user));

// --- Role-based authorization ---
server.use((req, res, next) => {
  const resource = resourceOf(req.url);
  const rules = PERMISSIONS[resource];
  const allowed = rules && rules[req.method];
  if (allowed && !allowed.includes(req.user.role)) {
    return fail(res, 403, `Role ${req.user.role} cannot ${req.method} ${resource}`);
  }
  next();
});

// --- Read-only helper endpoints ---
server.get('/validation/sku-exists', (req, res) => {
  const { sku, excludeId } = req.query;
  const exists = db().get('products').some((p) => p.sku.toLowerCase() === String(sku).toLowerCase() && p.id !== Number(excludeId)).value();
  res.jsonp({ exists });
});

server.get('/validation/email-exists', (req, res) => {
  const { email, excludeId } = req.query;
  const exists = db().get('users').some((u) => u.email.toLowerCase() === String(email).trim().toLowerCase() && u.id !== Number(excludeId)).value();
  res.jsonp({ exists });
});

function productDeleteBlocker(id) {
  const stock = db().get('stock').filter((s) => s.productId === id && s.onHand > 0).value();
  if (stock.length) return 'Product has stock on hand';
  const inOrder = (coll) => db().get(coll).some((o) => (o.items || []).some((l) => l.productId === id)).value();
  if (inOrder('purchaseOrders') || inOrder('salesOrders')) return 'Product is referenced in orders';
  return null;
}

server.get('/validation/product-deletable', (req, res) => {
  const reason = productDeleteBlocker(Number(req.query.id));
  res.jsonp({ deletable: !reason, reason });
});

server.get('/reports/low-stock', (req, res) => {
  const limit = Number(req.query.limit || 10);
  const rows = lowStockReport();
  res.header('X-Total-Count', String(rows.length));
  res.jsonp(rows.slice(0, limit));
});

// Live KPI snapshot (computed on every call so it always matches the data)
server.get('/dashboard', (req, res) => {
  const products = db().get('products').value();
  const stock = db().get('stock').value();
  const byId = new Map(products.map((p) => [p.id, p]));
  const stockValue = round2(stock.reduce((sum, s) => sum + s.onHand * (byId.get(s.productId)?.costPrice || 0), 0));
  const openPo = db().get('purchaseOrders').filter((p) => ['DRAFT', 'SUBMITTED', 'APPROVED', 'PARTIALLY_RECEIVED'].includes(p.status)).size().value();
  const pendingSo = db().get('salesOrders').filter((s) => ['DRAFT', 'CONFIRMED', 'PACKED'].includes(s.status)).size().value();

  const now = new Date();
  const months = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`);
  }
  const sales = new Map(months.map((m) => [m, 0]));
  db().get('salesOrders')
    .filter((s) => ['DISPATCHED', 'DELIVERED'].includes(s.status))
    .forEach((s) => {
      const key = String(s.orderDate).slice(0, 7);
      if (sales.has(key)) sales.set(key, round2(sales.get(key) + s.subtotal));
    })
    .value();

  res.jsonp({
    totalProducts: products.filter((p) => p.status !== 'DISCONTINUED').length,
    stockValue,
    lowStockCount: lowStockReport().length,
    openPurchaseOrders: openPo,
    pendingSalesOrders: pendingSo,
    monthlySales: months.map((month) => ({ month, value: sales.get(month) })),
  });
});

// Product list: "low stock only" filter is not expressible in json-server, so translate it to an id filter
server.use((req, res, next) => {
  if (req.method === 'GET' && resourceOf(req.url) === 'products' && req.query.lowStock !== undefined) {
    const wantLow = String(req.query.lowStock) === 'true';
    delete req.query.lowStock;
    if (wantLow) {
      const ids = lowStockReport().map((r) => String(r.productId));
      req.query.id = ids.length ? ids : ['-1'];
    }
  }
  next();
});

// --- Business validation (returns 403 / 409 / 422 like a real API) ---
server.use((req, res, next) => {
  const resource = resourceOf(req.url);
  const id = idOf(req.url);
  const body = req.body || {};
  const role = req.user.role;
  const existing = id != null && db().has(resource).value() && Array.isArray(db().get(resource).value())
    ? db().get(resource).find({ id }).value()
    : null;
  req.existing = existing ? JSON.parse(JSON.stringify(existing)) : null;
  const isWrite = ['POST', 'PUT', 'PATCH'].includes(req.method);

  if (id != null && ['PUT', 'PATCH', 'DELETE'].includes(req.method) && PERMISSIONS[resource] && !existing) {
    return fail(res, 404, 'Record not found');
  }

  // ---- products
  if (resource === 'products' && isWrite) {
    const { sku, costPrice, sellingPrice, mrp } = body;
    if (sku) {
      const dup = db().get('products').find((p) => p.sku.toLowerCase() === String(sku).toLowerCase() && p.id !== id).value();
      if (dup) return fail(res, 409, `SKU ${sku} already exists`, { field: 'sku' });
    }
    const merged = { ...(existing || {}), ...body };
    const errors = {};
    if (merged.sellingPrice != null && merged.costPrice != null && merged.sellingPrice < merged.costPrice) errors.sellingPrice = 'Selling price cannot be below cost price';
    if (merged.mrp != null && merged.sellingPrice != null && merged.sellingPrice > merged.mrp) errors.sellingPrice = 'Selling price cannot exceed MRP';
    if (costPrice != null && !(costPrice > 0)) errors.costPrice = 'Cost price must be greater than 0';
    if (mrp != null && !(mrp > 0)) errors.mrp = 'MRP must be greater than 0';
    if (sellingPrice != null && !(sellingPrice > 0)) errors.sellingPrice = errors.sellingPrice || 'Selling price must be greater than 0';
    if (Object.keys(errors).length) return fail(res, 422, 'Validation failed', { errors });
  }
  if (resource === 'products' && req.method === 'DELETE') {
    const reason = productDeleteBlocker(id);
    if (reason) return fail(res, 409, `${reason}. Mark it DISCONTINUED instead.`);
  }

  // ---- categories
  if (resource === 'categories' && isWrite) {
    const dup = db().get('categories').find((c) => c.id !== id && (
      (body.name && c.name.toLowerCase() === String(body.name).trim().toLowerCase()) ||
      (body.code && c.code.toLowerCase() === String(body.code).trim().toLowerCase()))).value();
    if (dup) return fail(res, 409, `Category ${dup.name} (${dup.code}) already exists`, { field: dup.code.toLowerCase() === String(body.code || '').toLowerCase() ? 'code' : 'name' });
  }
  if (resource === 'categories' && req.method === 'DELETE') {
    const count = db().get('products').filter({ categoryId: id }).size().value();
    if (count) return fail(res, 409, `Category has ${count} product(s) and cannot be deleted`);
  }

  // ---- suppliers / customers
  if ((resource === 'suppliers' || resource === 'customers') && isWrite) {
    const merged = { ...(existing || {}), ...body };
    if (body.gstin) {
      const dup = db().get(resource).find((p) => p.id !== id && p.gstin && p.gstin.toUpperCase() === String(body.gstin).toUpperCase()).value();
      if (dup) return fail(res, 409, `GSTIN ${body.gstin} is already used by ${dup.name}`, { field: 'gstin' });
    }
    const errors = {};
    if (merged.gstin && merged.address && merged.address.stateCode && merged.gstin.slice(0, 2) !== merged.address.stateCode) {
      errors.gstin = 'GSTIN state code does not match the address state';
    }
    if (resource === 'customers' && merged.creditLimit != null && (merged.creditLimit < 0 || merged.creditLimit > 10000000)) {
      errors.creditLimit = 'Credit limit must be between 0 and 1,00,00,000';
    }
    if (Object.keys(errors).length) return fail(res, 422, 'Validation failed', { errors });
  }
  if (resource === 'suppliers' && req.method === 'DELETE' && db().get('purchaseOrders').some({ supplierId: id }).value()) {
    return fail(res, 409, 'Supplier has purchase orders and cannot be deleted. Mark it INACTIVE instead.');
  }
  if (resource === 'customers' && req.method === 'DELETE' && db().get('salesOrders').some({ customerId: id }).value()) {
    return fail(res, 409, 'Customer has sales orders and cannot be deleted. Mark it INACTIVE instead.');
  }

  // ---- purchase orders
  if (resource === 'purchaseOrders') {
    if (req.method === 'PUT' && existing && existing.status !== 'DRAFT') {
      return fail(res, 409, `Only DRAFT purchase orders can be edited (current status ${existing.status})`);
    }
    if (req.method === 'POST' && body.status && !['DRAFT', 'SUBMITTED'].includes(body.status)) {
      return fail(res, 422, 'A new purchase order must be DRAFT or SUBMITTED');
    }
    if ((req.method === 'PATCH' || req.method === 'PUT') && existing && body.status && body.status !== existing.status || (req.method === 'PATCH' && existing && body.status === 'PARTIALLY_RECEIVED')) {
      if (!PO_TRANSITIONS[existing.status].includes(body.status)) {
        return fail(res, 409, `Cannot change purchase order from ${existing.status} to ${body.status}`);
      }
      if (['APPROVED', 'REJECTED'].includes(body.status) && !MANAGERS.includes(role)) {
        return fail(res, 403, 'Only MANAGER or ADMIN can approve purchase orders');
      }
      if (body.status === 'CLOSED' && !MANAGERS.includes(role)) {
        return fail(res, 403, 'Only MANAGER or ADMIN can close purchase orders');
      }
      if (body.status === 'REJECTED' && String(body.rejectionReason || '').trim().length < 10) {
        return fail(res, 422, 'Validation failed', { errors: { rejectionReason: 'Reason must be at least 10 characters' } });
      }
    }
    if (body.items && Array.isArray(body.items)) {
      const bad = body.items.find((l) => l.receivedQty != null && (l.receivedQty < 0 || l.receivedQty > l.quantity));
      if (bad) return fail(res, 422, `Received quantity for line ${bad.lineNo} exceeds the ordered quantity`);
    }
  }

  // ---- sales orders
  if (resource === 'salesOrders') {
    if (req.method === 'PUT' && existing && existing.status !== 'DRAFT') {
      return fail(res, 409, `Only DRAFT sales orders can be edited (current status ${existing.status})`);
    }
    if (req.method === 'POST' && body.status && body.status !== 'DRAFT') {
      return fail(res, 422, 'A new sales order must be saved as DRAFT and then confirmed');
    }
    if ((req.method === 'POST' || req.method === 'PUT') && Array.isArray(body.items)) {
      const limit = DISCOUNT_LIMITS[role] ?? 0;
      const errors = {};
      body.items.forEach((l, i) => {
        if (Number(l.discountPct || 0) > limit) errors[`items.${i}.discountPct`] = `Max discount for ${role} is ${limit}%`;
      });
      if (Object.keys(errors).length) return fail(res, 422, `Discount above ${limit}% is not allowed for ${role}`, { errors });
    }
    if (req.method === 'PATCH' && existing && body.status && body.status !== existing.status) {
      if (!SO_TRANSITIONS[existing.status].includes(body.status)) {
        return fail(res, 409, `Cannot change sales order from ${existing.status} to ${body.status}`);
      }
      if (body.status === 'CONFIRMED') {
        const short = existing.items.find((l) => availableFor(l.productId, existing.warehouseId) < l.quantity);
        if (short) return fail(res, 409, `Insufficient stock for ${short.productName}: available ${availableFor(short.productId, existing.warehouseId)}, ordered ${short.quantity}`);
        const customer = db().get('customers').find({ id: existing.customerId }).value();
        if (customer && customer.outstanding + existing.grandTotal > customer.creditLimit) {
          if (!body.creditOverride) {
            return fail(res, 422, `Credit limit exceeded for ${customer.name}`, { code: 'CREDIT_LIMIT' });
          }
          if (role !== 'ADMIN') return fail(res, 403, 'Only ADMIN can override the credit limit');
          if (String(body.creditOverrideReason || '').trim().length < 10) {
            return fail(res, 422, 'Validation failed', { errors: { creditOverrideReason: 'Reason must be at least 10 characters' } });
          }
        }
      }
      if (body.status === 'CANCELLED' && String(body.cancelReason || '').trim().length < 5) {
        return fail(res, 422, 'Validation failed', { errors: { cancelReason: 'Reason must be at least 5 characters' } });
      }
      if (body.status === 'DISPATCHED') {
        // Invoice raised on dispatch: customer outstanding goes up
        res.on('finish', () => {
          if (res.statusCode < 400) {
            const c = db().get('customers').find({ id: existing.customerId });
            if (c.value()) c.assign({ outstanding: round2((c.value().outstanding || 0) + existing.grandTotal) }).write();
          }
        });
      }
    }
  }

  // ---- stock & movements
  if (resource === 'stockMovements' && req.method === 'POST') {
    if (['ADJUSTMENT', 'TRANSFER_IN', 'TRANSFER_OUT'].includes(body.type) && !MANAGERS.includes(role)) {
      return fail(res, 403, 'Only MANAGER or ADMIN can adjust or transfer stock');
    }
    if (!Number.isInteger(body.quantity) || body.quantity === 0) {
      return fail(res, 422, 'Validation failed', { errors: { quantity: 'Quantity must be a non-zero integer' } });
    }
    if (body.type === 'ADJUSTMENT' && !body.reason) {
      return fail(res, 422, 'Validation failed', { errors: { reason: 'Reason is required' } });
    }
  }
  if (resource === 'stock' && isWrite) {
    const merged = { ...(existing || {}), ...body };
    if (merged.onHand < 0 || merged.reserved < 0) return fail(res, 422, 'Stock cannot be negative');
    if (merged.reserved > merged.onHand) return fail(res, 422, 'Reserved quantity cannot exceed on-hand quantity');
    if (req.method === 'POST' && db().get('stock').some({ productId: body.productId, warehouseId: body.warehouseId }).value()) {
      return fail(res, 409, 'A stock row already exists for this product and warehouse');
    }
  }

  // ---- users
  if (resource === 'users' && isWrite) {
    if (body.email) {
      body.email = String(body.email).trim().toLowerCase();
      const dup = db().get('users').find((u) => u.id !== id && u.email === body.email).value();
      if (dup) return fail(res, 409, `Email ${body.email} is already registered`, { field: 'email' });
    }
    if (req.method === 'POST' && (!body.password || String(body.password).length < 8)) {
      return fail(res, 422, 'Validation failed', { errors: { password: 'Password must be at least 8 characters' } });
    }
    if (req.method === 'PUT' && existing && !body.password) body.password = existing.password; // keep password
    if (req.method === 'PATCH' && body.password === '') delete body.password;
    if (id === req.user.id && ((body.status && body.status !== 'ACTIVE') || (body.role && body.role !== 'ADMIN'))) {
      return fail(res, 422, 'You cannot deactivate yourself or remove your own ADMIN role');
    }
  }
  if (resource === 'users' && req.method === 'DELETE' && id === req.user.id) {
    return fail(res, 422, 'You cannot delete your own account');
  }

  next();
});

// --- Audit stamps + audit log ---
server.use((req, res, next) => {
  const resource = resourceOf(req.url);
  if (!PERMISSIONS[resource]) return next();
  const now = new Date().toISOString();
  const body = req.body || {};
  if (req.method === 'POST') {
    body.createdAt = now;
    body.createdBy = req.user.id;
    body.createdByName = req.user.name;
  }
  if (['PUT', 'PATCH'].includes(req.method)) {
    body.updatedAt = now;
    body.updatedBy = req.user.id;
  }
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method) && resource !== 'auditLogs') {
    const before = req.existing;
    res.on('finish', () => {
      if (res.statusCode >= 400) return;
      const after = res.locals.data || body;
      const label = recordLabel(resource, before || after);
      let summary;
      if (req.method === 'POST') summary = `Created ${label}`;
      else if (req.method === 'DELETE') summary = `Deleted ${label}`;
      else {
        const changed = Object.keys(body)
          .filter((k) => !['updatedAt', 'updatedBy', 'password'].includes(k))
          .filter((k) => !before || JSON.stringify(before[k]) !== JSON.stringify(body[k]))
          .map((k) => (typeof body[k] === 'object' && body[k] !== null
            ? k
            : `${k}: ${before && before[k] !== undefined ? before[k] : '—'} → ${body[k]}`));
        summary = `${label}: ${changed.join(', ') || 'no changes'}`;
      }
      const logs = db().get('auditLogs');
      const maxId = logs.map('id').max().value() || 0;
      logs.push({
        id: maxId + 1,
        entity: resource,
        entityId: String(idOf(req.url) ?? (after && after.id) ?? ''),
        action: req.method,
        userId: req.user.id,
        userName: req.user.name,
        timestamp: now,
        summary: summary.slice(0, 300),
        reason: body.rejectionReason || body.creditOverrideReason || body.cancelReason || body.remarks || null,
      }).write();
    });
  }
  next();
});

// Never leak passwords
router.render = (req, res) => {
  let data = res.locals.data;
  if (resourceOf(req.path) === 'users') {
    data = Array.isArray(data) ? data.map(withoutPassword) : data && typeof data === 'object' ? withoutPassword(data) : data;
  }
  res.jsonp(data);
};

server.use(router);
server.listen(PORT, () => console.log(`StockSphere mock API running at http://localhost:${PORT} (delay ${DELAY} ms)`));
