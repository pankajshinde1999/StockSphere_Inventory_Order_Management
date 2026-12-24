/**
 * Generates a realistic, internally consistent StockSphere database.
 *
 *   npm run api:seed            -> writes mock-api/db.seed.json AND mock-api/db.json
 *   SEED_PRODUCTS=50 npm run api:seed
 *
 * The output is deterministic (fixed faker seed) so E2E tests can rely on it.
 * Records from the project specification (ids 1-4 etc.) are kept verbatim.
 */
const { faker } = require('@faker-js/faker/locale/en_IN');
const fs = require('fs');
const path = require('path');

faker.seed(20261218);

const SEED_FILE = path.join(__dirname, 'db.seed.json');
const DB_FILE = path.join(__dirname, 'db.json');
const PRODUCT_COUNT = Number(process.env.SEED_PRODUCTS || 200);
const TODAY = new Date(process.env.SEED_DATE || Date.now());

const isoDate = (d) => d.toISOString().slice(0, 10);
const daysAgo = (n) => new Date(TODAY.getTime() - n * 86400000);
const round2 = (n) => Math.round(n * 100) / 100;

// ---------------------------------------------------------------- reference data
const STATES = [
  { state: 'Maharashtra', code: '27', cities: [['Pune', '411'], ['Mumbai', '400'], ['Nashik', '422'], ['Nagpur', '440']] },
  { state: 'Gujarat', code: '24', cities: [['Ahmedabad', '380'], ['Surat', '395'], ['Vadodara', '390'], ['Rajkot', '360']] },
  { state: 'Karnataka', code: '29', cities: [['Bengaluru', '560'], ['Mysuru', '570']] },
  { state: 'Tamil Nadu', code: '33', cities: [['Chennai', '600'], ['Coimbatore', '641']] },
  { state: 'Delhi', code: '07', cities: [['New Delhi', '110']] },
  { state: 'Telangana', code: '36', cities: [['Hyderabad', '500']] },
  { state: 'Rajasthan', code: '08', cities: [['Jaipur', '302']] },
];

const users = [
  { id: 1, name: 'Ritika Sharma', email: 'admin@stocksphere.in', password: 'Admin@123', role: 'ADMIN', status: 'ACTIVE', phone: '9820012345', defaultWarehouseId: 1 },
  { id: 2, name: 'Amit Kulkarni', email: 'manager@stocksphere.in', password: 'Manager@123', role: 'MANAGER', status: 'ACTIVE', phone: '9822054321', defaultWarehouseId: 1 },
  { id: 3, name: 'Sandeep Yadav', email: 'staff@stocksphere.in', password: 'Staff@123', role: 'STAFF', status: 'ACTIVE', phone: '9867011122', defaultWarehouseId: 2 },
  { id: 4, name: 'Neha Iyer', email: 'viewer@stocksphere.in', password: 'Viewer@123', role: 'VIEWER', status: 'ACTIVE', phone: '9930099887', defaultWarehouseId: 1 },
  { id: 5, name: 'Farhan Qureshi', email: 'inactive@stocksphere.in', password: 'Inactive@123', role: 'STAFF', status: 'INACTIVE', phone: '9811122233', defaultWarehouseId: 3 },
];

const categories = [
  { id: 1, name: 'Bearings', code: 'BRG', description: 'Ball and roller bearings' },
  { id: 2, name: 'Fasteners', code: 'FST', description: 'Bolts, nuts, screws, washers' },
  { id: 3, name: 'Electrical', code: 'ELC', description: 'Cables, switches, MCBs' },
  { id: 4, name: 'Lubricants', code: 'LUB', description: 'Industrial oils and greases' },
  { id: 5, name: 'Power Tools', code: 'PWT', description: 'Drills, grinders, cutters' },
  { id: 6, name: 'Safety Equipment', code: 'SFT', description: 'Helmets, gloves, goggles, shoes' },
  { id: 7, name: 'Packaging', code: 'PKG', description: 'Stretch film, tapes, cartons (no products yet)' },
];

const warehouses = [
  { id: 1, code: 'MUM-BHW', name: 'Bhiwandi Main Warehouse', city: 'Bhiwandi', state: 'Maharashtra', stateCode: '27', capacity: 50000 },
  { id: 2, code: 'PUN-CHK', name: 'Chakan Warehouse', city: 'Pune', state: 'Maharashtra', stateCode: '27', capacity: 20000 },
  { id: 3, code: 'AMD-SNL', name: 'Sanand Warehouse', city: 'Ahmedabad', state: 'Gujarat', stateCode: '24', capacity: 15000 },
];

// ---------------------------------------------------------------- products
const NAME_PARTS = {
  1: { items: ['Deep Groove Ball Bearing', 'Taper Roller Bearing', 'Spherical Roller Bearing', 'Needle Roller Bearing', 'Pillow Block Bearing', 'Angular Contact Bearing'], hsn: '848210', gst: 18 },
  2: { items: ['Hex Bolt', 'Allen Cap Screw', 'Hex Nut', 'Spring Washer', 'Anchor Fastener', 'Stud Bolt'], hsn: '731815', gst: 18 },
  3: { items: ['FR PVC Copper Cable', 'MCB Single Pole', 'Modular Switch', 'Cable Tray', 'LED Flood Light', 'Contactor'], hsn: '854449', gst: 18 },
  4: { items: ['Hydraulic Oil ISO VG', 'Gear Oil EP', 'Lithium Grease EP', 'Cutting Oil', 'Compressor Oil'], hsn: '340319', gst: 18 },
  5: { items: ['Rotary Hammer Drill', 'Angle Grinder', 'Cordless Impact Driver', 'Chop Saw', 'Heat Gun'], hsn: '846721', gst: 18 },
  6: { items: ['Safety Helmet', 'Nitrile Gloves', 'Safety Goggles', 'Safety Shoes', 'Ear Muffs', 'Reflective Jacket'], hsn: '650610', gst: 12 },
};
const UNITS = { 1: 'PCS', 2: 'BOX', 3: 'PCS', 4: 'LTR', 5: 'PCS', 6: 'PCS' };

const products = [
  { id: 1, sku: 'SKU-00001', name: 'Deep Groove Ball Bearing 6205-2RS', categoryId: 1, unit: 'PCS', hsnCode: '84821011', gstRate: 18, costPrice: 145, sellingPrice: 195, mrp: 240, reorderLevel: 100, status: 'ACTIVE', description: '25x52x15 mm, double rubber sealed', imageUrl: 'https://picsum.photos/seed/1/300/300', createdAt: '2025-04-12T09:30:00.000Z' },
  { id: 2, sku: 'SKU-00002', name: 'Hex Bolt M12 x 50 (Grade 8.8)', categoryId: 2, unit: 'BOX', hsnCode: '73181500', gstRate: 18, costPrice: 620, sellingPrice: 790, mrp: 900, reorderLevel: 40, status: 'ACTIVE', description: 'Box of 100, zinc plated', imageUrl: 'https://picsum.photos/seed/2/300/300', createdAt: '2025-05-02T11:00:00.000Z' },
  { id: 3, sku: 'SKU-00003', name: 'FR PVC Copper Cable 2.5 sq mm (90 m)', categoryId: 3, unit: 'PCS', hsnCode: '85444999', gstRate: 18, costPrice: 2350, sellingPrice: 2899, mrp: 3400, reorderLevel: 25, status: 'ACTIVE', description: 'ISI marked, red', imageUrl: 'https://picsum.photos/seed/3/300/300', createdAt: '2025-06-18T08:15:00.000Z' },
  { id: 4, sku: 'SKU-00004', name: 'Lithium Grease EP2 (18 kg bucket)', categoryId: 4, unit: 'PCS', hsnCode: '34031900', gstRate: 18, costPrice: 3900, sellingPrice: 4650, mrp: 5200, reorderLevel: 10, status: 'INACTIVE', description: 'Multipurpose extreme pressure grease', imageUrl: 'https://picsum.photos/seed/4/300/300', createdAt: '2025-07-21T10:45:00.000Z' },
];

for (let id = products.length + 1; id <= PRODUCT_COUNT; id++) {
  const categoryId = faker.number.int({ min: 1, max: 6 });
  const part = NAME_PARTS[categoryId];
  const cost = faker.number.int({ min: 40, max: 18000 });
  const selling = Math.round(cost * faker.number.float({ min: 1.12, max: 1.55 }));
  products.push({
    id,
    sku: `SKU-${String(id).padStart(5, '0')}`,
    name: `${faker.helpers.arrayElement(part.items)} ${faker.string.alphanumeric({ length: 4, casing: 'upper' })}`,
    categoryId,
    unit: UNITS[categoryId],
    hsnCode: `${part.hsn}${faker.string.numeric(2)}`,
    gstRate: part.gst,
    costPrice: cost,
    sellingPrice: selling,
    mrp: Math.round(selling * faker.number.float({ min: 1.05, max: 1.2 })),
    reorderLevel: faker.number.int({ min: 5, max: 100 }),
    status: faker.helpers.weightedArrayElement([
      { value: 'ACTIVE', weight: 17 },
      { value: 'INACTIVE', weight: 2 },
      { value: 'DISCONTINUED', weight: 1 },
    ]),
    description: `${faker.helpers.arrayElement(['Industrial grade', 'Heavy duty', 'ISI marked', 'Premium quality', 'Export quality'])} ${part.items[0].toLowerCase()} family item`,
    imageUrl: `https://picsum.photos/seed/${id}/300/300`,
    createdAt: faker.date.past({ years: 2, refDate: TODAY }).toISOString(),
  });
}

// ---------------------------------------------------------------- stock + opening movements
const stock = [
  { id: 1, productId: 1, warehouseId: 1, onHand: 420, reserved: 60 },
  { id: 2, productId: 1, warehouseId: 2, onHand: 75, reserved: 0 },
  { id: 3, productId: 2, warehouseId: 1, onHand: 32, reserved: 10 },
  { id: 4, productId: 3, warehouseId: 3, onHand: 18, reserved: 5 },
];
const stockMovements = [
  { id: 1, productId: 1, warehouseId: 1, type: 'IN', quantity: 500, referenceType: 'PO', referenceId: 1, reason: null, createdBy: 3, createdByName: 'Sandeep Yadav', createdAt: daysAgo(46).toISOString() },
  { id: 2, productId: 1, warehouseId: 1, type: 'OUT', quantity: 80, referenceType: 'SO', referenceId: 1, reason: null, createdBy: 3, createdByName: 'Sandeep Yadav', createdAt: daysAgo(33).toISOString() },
  { id: 3, productId: 2, warehouseId: 1, type: 'ADJUSTMENT', quantity: -3, referenceType: 'MANUAL', referenceId: null, reason: 'DAMAGE', remarks: 'Rusted box found in audit', createdBy: 2, createdByName: 'Amit Kulkarni', createdAt: daysAgo(28).toISOString() },
];

for (const p of products.slice(4)) {
  if (p.status === 'DISCONTINUED' && faker.datatype.boolean()) continue; // some discontinued items have no stock
  const whs = faker.helpers.arrayElements([1, 2, 3], { min: 1, max: 3 });
  const lowStock = faker.number.int({ min: 1, max: 10 }) === 1; // ~10% below reorder level
  for (const warehouseId of whs) {
    const onHand = lowStock
      ? faker.number.int({ min: 0, max: Math.max(1, Math.floor(p.reorderLevel / whs.length / 2)) })
      : faker.number.int({ min: p.reorderLevel, max: p.reorderLevel * 6 });
    stock.push({ id: stock.length + 1, productId: p.id, warehouseId, onHand, reserved: 0 });
    if (onHand > 0) {
      stockMovements.push({
        id: stockMovements.length + 1, productId: p.id, warehouseId, type: 'IN', quantity: onHand,
        referenceType: 'OPENING', referenceId: null, reason: null, createdBy: 1, createdByName: 'Ritika Sharma',
        createdAt: faker.date.between({ from: daysAgo(170), to: daysAgo(60) }).toISOString(),
      });
    }
  }
}

// ---------------------------------------------------------------- parties
const PAN_TYPES = ['C', 'F', 'P'];
function makePan() {
  return `${faker.string.alpha({ length: 3, casing: 'upper' })}${faker.helpers.arrayElement(PAN_TYPES)}${faker.string.alpha({ length: 1, casing: 'upper' })}${faker.string.numeric(4)}${faker.string.alpha({ length: 1, casing: 'upper' })}`;
}
function makeParty(id, kind) {
  const st = faker.helpers.arrayElement(STATES);
  const [city, pinPrefix] = faker.helpers.arrayElement(st.cities);
  const pan = makePan();
  const suffix = kind === 'supplier'
    ? faker.helpers.arrayElement(['Industries', 'Traders', 'Enterprises', 'Pvt Ltd', 'Supply Co.', 'Engineering'])
    : faker.helpers.arrayElement(['Auto Components', 'Engineering Works', 'Fabricators', 'Infra Projects', 'Pumps Pvt Ltd', 'Machine Tools']);
  const first = faker.person.firstName();
  const last = faker.person.lastName();
  const party = {
    id,
    name: `${faker.helpers.arrayElement([last, faker.location.city(), 'Shree ' + first, 'National', 'Bharat', 'Om Sai', 'Vishwa'])} ${suffix}`,
    gstin: `${st.code}${pan}${faker.number.int({ min: 1, max: 9 })}Z${faker.string.alphanumeric({ length: 1, casing: 'upper' })}`,
    pan,
    contactPerson: `${first} ${last}`,
    phone: `${faker.helpers.arrayElement(['9', '8', '7'])}${faker.string.numeric(9)}`,
    email: `${kind === 'supplier' ? 'sales' : 'purchase'}${id}@${last.toLowerCase().replace(/[^a-z]/g, '')}${id}.in`,
    paymentTermsDays: faker.helpers.arrayElement([0, 7, 15, 30, 45, 60]),
    status: faker.helpers.weightedArrayElement([{ value: 'ACTIVE', weight: 9 }, { value: 'INACTIVE', weight: 1 }]),
    address: {
      line1: `${faker.helpers.arrayElement(['Plot', 'Shed', 'Gala', 'Unit'])} ${faker.number.int({ min: 1, max: 250 })}, ${faker.helpers.arrayElement(['MIDC', 'GIDC', 'Industrial Estate', 'SIDCO', 'KIADB'])} ${faker.location.street()}`,
      city,
      state: st.state,
      stateCode: st.code,
      pincode: `${pinPrefix}${faker.string.numeric({ length: 3, allowLeadingZeros: true })}`,
    },
  };
  if (kind === 'customer') {
    party.creditLimit = faker.helpers.arrayElement([100000, 200000, 300000, 500000, 1000000]);
    party.outstanding = Math.round(party.creditLimit * faker.number.float({ min: 0, max: 0.7 }));
  }
  return party;
}

const suppliers = [
  { id: 1, name: 'Shree Ganesh Bearings Pvt Ltd', gstin: '27AABCS1234F1Z5', pan: 'AABCS1234F', contactPerson: 'Mahesh Patil', phone: '9822333444', email: 'sales@sgbearings.in', paymentTermsDays: 30, status: 'ACTIVE', address: { line1: 'Plot 14, MIDC Bhosari', city: 'Pune', state: 'Maharashtra', stateCode: '27', pincode: '411026' } },
  { id: 2, name: 'Gujarat Fasteners Co.', gstin: '24AAFFG5678K1Z2', pan: 'AAFFG5678K', contactPerson: 'Hitesh Shah', phone: '9925011223', email: 'orders@gujfast.co.in', paymentTermsDays: 45, status: 'ACTIVE', address: { line1: 'GIDC Vatva, Phase 4', city: 'Ahmedabad', state: 'Gujarat', stateCode: '24', pincode: '382445' } },
];
for (let id = 3; id <= 15; id++) suppliers.push(makeParty(id, 'supplier'));

const customers = [
  { id: 1, name: 'Precision Auto Components', gstin: '27AAGCP4321M1Z8', pan: 'AAGCP4321M', contactPerson: 'Rahul Deshmukh', phone: '9890123456', email: 'purchase@precisionauto.in', creditLimit: 500000, outstanding: 182000, paymentTermsDays: 30, status: 'ACTIVE', address: { line1: 'Gat No. 120, Chakan Industrial Area', city: 'Pune', state: 'Maharashtra', stateCode: '27', pincode: '410501' } },
  { id: 2, name: 'Sunrise Engineering Works', gstin: '24AAKFS8765Q1Z3', pan: 'AAKFS8765Q', contactPerson: 'Jignesh Mehta', phone: '9824098765', email: 'accounts@sunriseeng.in', creditLimit: 200000, outstanding: 195500, paymentTermsDays: 15, status: 'ACTIVE', address: { line1: 'Shed 7, Naroda GIDC', city: 'Ahmedabad', state: 'Gujarat', stateCode: '24', pincode: '382330' } },
];
for (let id = 3; id <= 40; id++) customers.push(makeParty(id, 'customer'));

// ---------------------------------------------------------------- orders
function totals(lines, intraState, priceKey) {
  let subtotal = 0;
  let tax = 0;
  for (const l of lines) {
    const taxable = l.quantity * l[priceKey] * (1 - (l.discountPct || 0) / 100);
    subtotal += taxable;
    tax += (taxable * l.gstRate) / 100;
  }
  subtotal = round2(subtotal);
  tax = round2(tax);
  return { subtotal, taxType: intraState ? 'CGST_SGST' : 'IGST', taxAmount: tax, grandTotal: round2(subtotal + tax) };
}
const wh = (id) => warehouses.find((w) => w.id === id);
const sup = (id) => suppliers.find((s) => s.id === id);
const cus = (id) => customers.find((c) => c.id === id);
const prod = (id) => products.find((p) => p.id === id);

function po(id, supplierId, warehouseId, status, orderDaysAgo, items, extra = {}) {
  const lines = items.map(([productId, quantity, receivedQty], i) => {
    const p = prod(productId);
    return { lineNo: i + 1, productId, productName: p.name, sku: p.sku, quantity, receivedQty, unitCost: p.costPrice, gstRate: p.gstRate };
  });
  const intra = sup(supplierId).address.stateCode === wh(warehouseId).stateCode;
  const orderDate = daysAgo(orderDaysAgo);
  return {
    id, poNumber: `PO-${orderDate.getFullYear()}-${String(id).padStart(4, '0')}`, supplierId, warehouseId, status,
    orderDate: isoDate(orderDate), expectedDate: isoDate(new Date(orderDate.getTime() + 10 * 86400000)), notes: '',
    items: lines, ...totals(lines, intra, 'unitCost'),
    approvedBy: null, approvedAt: null, rejectionReason: null, createdBy: 3, createdByName: 'Sandeep Yadav',
    createdAt: orderDate.toISOString(), ...extra,
  };
}

const purchaseOrders = [
  po(1, 1, 1, 'RECEIVED', 51, [[1, 500, 500]], { notes: 'Urgent replenishment', approvedBy: 2, approvedAt: daysAgo(50).toISOString() }),
  po(2, 2, 1, 'SUBMITTED', 8, [[2, 60, 0]]),
  po(3, 1, 2, 'DRAFT', 2, [[1, 200, 0], [5, 50, 0]], { notes: 'Monthly top-up' }),
  po(4, 2, 3, 'APPROVED', 6, [[2, 100, 0], [6, 40, 0]], { approvedBy: 2, approvedAt: daysAgo(5).toISOString() }),
  po(5, 3, 1, 'PARTIALLY_RECEIVED', 15, [[7, 120, 60], [8, 30, 30]], { approvedBy: 1, approvedAt: daysAgo(14).toISOString() }),
  po(6, 4, 2, 'REJECTED', 20, [[9, 10, 0]], { rejectionReason: 'Price higher than last quotation' }),
  po(7, 5, 1, 'CANCELLED', 25, [[10, 25, 0]]),
];

function so(id, customerId, warehouseId, status, orderDaysAgo, items, extra = {}) {
  const lines = items.map(([productId, quantity, discountPct], i) => {
    const p = prod(productId);
    return { lineNo: i + 1, productId, productName: p.name, sku: p.sku, quantity, unitPrice: p.sellingPrice, discountPct, gstRate: p.gstRate };
  });
  const intra = cus(customerId).address.stateCode === wh(warehouseId).stateCode;
  const orderDate = daysAgo(orderDaysAgo);
  return {
    id, soNumber: `SO-${orderDate.getFullYear()}-${String(id).padStart(4, '0')}`, customerId, warehouseId, status,
    orderDate: isoDate(orderDate), deliveryDate: isoDate(new Date(orderDate.getTime() + 3 * 86400000)), notes: '',
    items: lines, ...totals(lines, intra, 'unitPrice'),
    creditOverride: false, creditOverrideReason: null, cancelReason: null,
    createdBy: 3, createdByName: 'Sandeep Yadav', createdAt: orderDate.toISOString(), ...extra,
  };
}

const salesOrders = [
  so(1, 1, 1, 'DELIVERED', 34, [[1, 80, 5]]),
  so(2, 1, 1, 'CONFIRMED', 3, [[1, 60, 0]], { confirmedAt: daysAgo(2).toISOString() }),
  so(3, 1, 1, 'PACKED', 4, [[2, 10, 5]], { confirmedAt: daysAgo(4).toISOString() }),
  so(4, 2, 3, 'CONFIRMED', 1, [[3, 5, 0]], { confirmedAt: daysAgo(1).toISOString() }),
  so(5, 3, 2, 'DRAFT', 0, [[1, 20, 0]]),
];
// Historical delivered orders spread across the last 6 months (feeds the sales chart)
const deliverable = products.filter((p) => p.status === 'ACTIVE').slice(4, 60);
for (let i = 0; i < 36; i++) {
  const id = salesOrders.length + 1;
  const customerId = faker.number.int({ min: 3, max: 40 });
  const lines = faker.helpers.arrayElements(deliverable, { min: 1, max: 3 })
    .map((p) => [p.id, faker.number.int({ min: 2, max: 40 }), faker.helpers.arrayElement([0, 0, 5, 10])]);
  salesOrders.push(so(id, customerId, faker.number.int({ min: 1, max: 3 }), 'DELIVERED', faker.number.int({ min: 6, max: 175 }), lines));
}

const auditLogs = [
  { id: 1, entity: 'purchaseOrders', entityId: '1', action: 'PATCH', userId: 2, userName: 'Amit Kulkarni', timestamp: daysAgo(50).toISOString(), summary: 'PO-' + daysAgo(51).getFullYear() + '-0001: status → APPROVED', reason: null },
];

const db = { users, categories, warehouses, products, stock, stockMovements, suppliers, customers, purchaseOrders, salesOrders, auditLogs };

const json = JSON.stringify(db, null, 2);
fs.writeFileSync(SEED_FILE, json);
fs.writeFileSync(DB_FILE, json);
console.log(
  `Seeded ${products.length} products, ${stock.length} stock rows, ${suppliers.length} suppliers, ` +
  `${customers.length} customers, ${purchaseOrders.length} POs, ${salesOrders.length} SOs -> db.seed.json + db.json`,
);
