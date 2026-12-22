/**
 * Rubaiya Self-Service — Local Wi-Fi Router LAN Hub Server
 * Zero external dependencies (pure Node.js built-ins).
 *
 * Purpose:
 * - Connects Customer Kiosk phones and Admin phones over the shop's SAME Wi-Fi router
 *   with < 5ms latency even when internet is slow or completely offline.
 * - Stores all transactions & catalog snapshots safely on local disk (data/store.json).
 * - Admin phone automatically backs up unsynced transactions to Firebase Firestore
 *   whenever internet is available.
 * - Also serves ../dist directly if built, so router devices can open http://<LAN_IP>:4040
 *   in any browser with zero internet.
 */
import crypto from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4040);
const HOST = process.env.HOST || '0.0.0.0';
const DATA_DIR = path.join(__dirname, 'data');
const BACKUP_DIR = path.join(DATA_DIR, 'backups');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
const DIST_DIR = path.resolve(__dirname, '../dist');

const TERMINAL_STATUSES = new Set(['SUCCESS', 'REJECTED', 'FAILED', 'CANCELLED']);
const VALID_ID = /^[a-zA-Z0-9_-]{1,128}$/;

fs.mkdirSync(BACKUP_DIR, { recursive: true });

function defaultStore() {
  const pairingKey = (process.env.HUB_PAIRING_KEY || crypto.randomInt(100000, 999999).toString()).trim();
  return {
    pairingKey,
    lockStatus: 'IDLE',
    activeTransactionId: '',
    lastTransactionId: '',
    kioskStatus: {
      lockActive: false,
      transactionId: '',
      serviceCategory: '',
      serviceTypeLabelBn: '',
      providerId: '',
      providerNameBn: '',
      providerColor: '#059669',
      maskedMobile: '',
      amount: 0,
      chargeRounded: 0,
      totalPayable: 0,
      cashPayoutAmount: 0,
      status: 'IDLE',
      updatedAtMs: Date.now(),
    },
    transactions: [],
    deletedTransactionIds: [],
    catalog: null,
    updatedAtMs: Date.now(),
  };
}

function loadStore() {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(STORE_PATH, 'utf8'));
      const base = defaultStore();
      return {
        ...base,
        ...parsed,
        pairingKey: process.env.HUB_PAIRING_KEY || parsed.pairingKey || base.pairingKey,
        transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
        deletedTransactionIds: Array.isArray(parsed.deletedTransactionIds)
          ? parsed.deletedTransactionIds
          : [],
      };
    }
  } catch (err) {
    console.warn('Warning: failed to load existing store.json, creating fresh store:', err.message);
  }
  const fresh = defaultStore();
  saveStore(fresh);
  return fresh;
}

let lastDailyBackupKey = '';
function saveStore(nextStore) {
  nextStore.updatedAtMs = Date.now();
  const tmpPath = `${STORE_PATH}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(nextStore, null, 2), 'utf8');
  fs.renameSync(tmpPath, STORE_PATH);

  // Automatic daily snapshot backup inside data/backups/
  const dayKey = new Date().toISOString().slice(0, 10);
  if (dayKey !== lastDailyBackupKey) {
    lastDailyBackupKey = dayKey;
    try {
      const backupFile = path.join(BACKUP_DIR, `store-${dayKey}.json`);
      fs.copyFileSync(STORE_PATH, backupFile);
    } catch {
      // ignore backup copy errors
    }
  }
}

const store = loadStore();
const sseClients = new Set();

function maskMobileBn(mobile) {
  const clean = String(mobile || '').replace(/\D/g, '');
  if (clean.length !== 11) return '•••••••••••';
  const toBn = (s) => s.replace(/\d/g, (d) => '০১২৩৪৫৬৭৮৯'[Number(d)]);
  return `${toBn(clean.slice(0, 3))}••••${toBn(clean.slice(7))}`;
}

function getPendingBackupCount() {
  return store.transactions.filter((t) => t.cloudSynced !== true).length;
}

function setCors(res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,X-Hub-Key');
  res.setHeader('Access-Control-Max-Age', '86400');
}

function sendJson(res, status, data) {
  setCors(res);
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

function checkAdminKey(req) {
  const provided = String(req.headers['x-hub-key'] || '').trim();
  const expected = String(store.pairingKey || '').trim();
  if (!provided || !expected) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function readJsonBody(req, maxBytes = 4 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('PAYLOAD_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function broadcast(event, payload) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of sseClients) {
    try {
      client.write(msg);
    } catch {
      sseClients.delete(client);
    }
  }
}

function publicStateSnapshot() {
  return {
    lockStatus: store.lockStatus,
    activeTransactionId: store.activeTransactionId,
    kioskStatus: store.kioskStatus,
    catalog: store.catalog,
    pendingBackupCount: getPendingBackupCount(),
    updatedAtMs: store.updatedAtMs,
  };
}

function sanitizeTransactionForBackup(tx) {
  const { cloudSynced: _cs, localCreatedAtMs: _lc, localUpdatedAtMs: _lu, ...rest } = tx;
  return rest;
}

function calcCashOutCharge(amount, chargePerThousand, roundingMethod) {
  const safeAmount = Math.max(0, Math.floor(Number(amount) || 0));
  const rateScaled = Math.round(Math.max(0, Number(chargePerThousand) || 0) * 1000);
  const chargeScaled = safeAmount * rateScaled;
  const chargeOriginal = Number((chargeScaled / 1_000_000).toFixed(4));
  const wholePart = Math.floor(chargeScaled / 1_000_000);
  const remainder = chargeScaled % 1_000_000;
  let chargeRounded;
  if (roundingMethod === 'CEIL') {
    chargeRounded = remainder > 0 ? wholePart + 1 : wholePart;
  } else if (roundingMethod === 'FLOOR') {
    chargeRounded = wholePart;
  } else {
    chargeRounded = remainder >= 500_000 ? wholePart + 1 : wholePart;
  }
  return {
    chargeOriginal,
    chargeRounded,
    totalPayable: safeAmount + chargeRounded,
    cashPayoutAmount: safeAmount,
  };
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

function serveStatic(req, res, pathname) {
  if (!fs.existsSync(DIST_DIR)) {
    sendJson(res, 200, {
      ok: true,
      name: 'Rubaiya Self-Service Local LAN Hub',
      message: 'API চালু আছে। ওয়েব UI চালাতে প্রজেক্টে npm run build দিন।',
    });
    return;
  }

  let safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
  if (safePath === '/' || safePath === '\\') safePath = '/index.html';
  let fullPath = path.join(DIST_DIR, safePath);

  if (!fullPath.startsWith(DIST_DIR) || !fs.existsSync(fullPath) || fs.statSync(fullPath).isDirectory()) {
    fullPath = path.join(DIST_DIR, 'index.html');
  }

  const ext = path.extname(fullPath).toLowerCase();
  res.writeHead(200, {
    'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=86400',
  });
  fs.createReadStream(fullPath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;

  if (req.method === 'OPTIONS') {
    setCors(res);
    res.writeHead(204);
    res.end();
    return;
  }

  try {
    // 1. Health check
    if (req.method === 'GET' && pathname === '/api/health') {
      sendJson(res, 200, {
        ok: true,
        mode: 'LAN_HUB',
        lockStatus: store.lockStatus,
        activeTransactionId: store.activeTransactionId,
        pendingBackupCount: getPendingBackupCount(),
        uptimeSec: Math.floor(process.uptime()),
        serverTimeMs: Date.now(),
      });
      return;
    }

    // 2. Real-time Server-Sent Events stream (instant < 10ms router sync)
    if (req.method === 'GET' && pathname === '/api/events') {
      setCors(res);
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache, no-transform',
        Connection: 'keep-alive',
      });
      const includeTransactions =
        url.searchParams.get('key') && url.searchParams.get('key') === store.pairingKey;
      res.write(
        `event: init\ndata: ${JSON.stringify({
          ...publicStateSnapshot(),
          ...(includeTransactions ? { transactions: store.transactions } : {}),
        })}\n\n`
      );
      sseClients.add(res);
      req.on('close', () => sseClients.delete(res));
      return;
    }

    // 3. Snapshot state (transactions only returned with valid pairing key)
    if (req.method === 'GET' && pathname === '/api/state') {
      const isAdmin = checkAdminKey(req);
      sendJson(res, 200, {
        ...publicStateSnapshot(),
        ...(isAdmin ? { transactions: store.transactions, deletedTransactionIds: store.deletedTransactionIds } : {}),
      });
      return;
    }

    // 4. Customer submits new transaction (atomic single-active-lock)
    if (req.method === 'POST' && pathname === '/api/transactions') {
      const body = await readJsonBody(req);
      if (store.lockStatus === 'LOCKED') {
        sendJson(res, 409, { error: 'KIOSK_BUSY' });
        return;
      }

      const txId = String(body.transactionId || '').trim();
      const mobileNumber = String(body.mobileNumber || '').replace(/\D/g, '');
      const amount = Math.floor(Number(body.amount) || 0);
      if (!VALID_ID.test(txId) || !/^01[3-9]\d{8}$/.test(mobileNumber) || amount < 1) {
        sendJson(res, 400, { error: 'INVALID_PAYLOAD' });
        return;
      }

      const nowMs = Date.now();
      let record;
      if (body.kind === 'CASHOUT') {
        const calc = calcCashOutCharge(amount, body.chargePerThousand, body.roundingMethod || 'ROUND');
        record = {
          transactionId: txId,
          serviceCategory: 'CASHOUT',
          serviceTypeId: 'cash_out',
          serviceTypeLabelBn: 'ক্যাশ আউট',
          providerId: String(body.providerId || 'bkash').slice(0, 64),
          providerNameBn: String(body.providerNameBn || 'ক্যাশ আউট').slice(0, 80),
          providerColor: String(body.providerColor || '#059669').slice(0, 20),
          mobileNumber,
          amount,
          chargeOriginal: calc.chargeOriginal,
          chargeRounded: calc.chargeRounded,
          chargePerThousandSnapshot: Number(body.chargePerThousand) || 0,
          roundingMethodSnapshot: String(body.roundingMethod || 'ROUND'),
          totalPayable: calc.totalPayable,
          cashPayoutAmount: calc.cashPayoutAmount,
          status: 'PENDING',
          cashDeliveryConfirmed: false,
          paymentVerifiedManually: false,
          customerSessionToken: String(body.sessionToken || '').slice(0, 100),
          cloudSynced: false,
          localCreatedAtMs: nowMs,
          localUpdatedAtMs: nowMs,
        };
      } else {
        record = {
          transactionId: txId,
          serviceCategory: String(body.serviceCategory || 'MFS'),
          serviceTypeId: String(body.serviceTypeId || 'send_money').slice(0, 64),
          serviceTypeLabelBn: String(body.serviceTypeLabelBn || 'সেন্ড মানি').slice(0, 80),
          providerId: String(body.providerId || 'service').slice(0, 64),
          providerNameBn: String(body.providerNameBn || 'সেবা').slice(0, 80),
          providerColor: String(body.providerColor || '#059669').slice(0, 20),
          mobileNumber,
          amount,
          chargeOriginal: 0,
          chargeRounded: 0,
          chargePerThousandSnapshot: 0,
          roundingMethodSnapshot: 'NONE',
          totalPayable: amount,
          cashPayoutAmount: 0,
          status: 'PENDING',
          cashDeliveryConfirmed: false,
          paymentVerifiedManually: false,
          customerSessionToken: String(body.sessionToken || '').slice(0, 100),
          cloudSynced: false,
          localCreatedAtMs: nowMs,
          localUpdatedAtMs: nowMs,
        };
      }

      store.transactions.unshift(record);
      if (store.transactions.length > 2000) {
        store.transactions = store.transactions.slice(0, 2000);
      }
      store.lockStatus = 'LOCKED';
      store.activeTransactionId = txId;
      store.kioskStatus = {
        lockActive: true,
        transactionId: txId,
        serviceCategory: record.serviceCategory,
        serviceTypeLabelBn: record.serviceTypeLabelBn,
        providerId: record.providerId,
        providerNameBn: record.providerNameBn,
        providerColor: record.providerColor,
        maskedMobile: maskMobileBn(record.mobileNumber),
        amount: record.amount,
        chargeRounded: record.chargeRounded,
        totalPayable: record.totalPayable,
        cashPayoutAmount: record.cashPayoutAmount,
        status: 'PENDING',
        updatedAtMs: nowMs,
      };
      saveStore(store);

      broadcast('state', publicStateSnapshot());
      broadcast('transaction', { action: 'CREATE', transaction: record });
      sendJson(res, 201, { ok: true, transactionId: txId, transaction: record });
      return;
    }

    // 5. Admin transitions transaction status over LAN
    const statusMatch = pathname.match(/^\/api\/transactions\/([a-zA-Z0-9_-]+)\/status$/);
    if (req.method === 'POST' && statusMatch) {
      if (!checkAdminKey(req)) {
        sendJson(res, 401, { error: 'INVALID_HUB_KEY' });
        return;
      }
      const txId = statusMatch[1];
      const body = await readJsonBody(req);
      const tx = store.transactions.find((t) => t.transactionId === txId);
      if (!tx) {
        sendJson(res, 404, { error: 'NOT_FOUND' });
        return;
      }
      if (TERMINAL_STATUSES.has(tx.status)) {
        sendJson(res, 409, { error: 'ALREADY_TERMINAL' });
        return;
      }
      const newStatus = String(body.newStatus || '');
      if (
        newStatus === 'SUCCESS' &&
        tx.serviceCategory === 'CASHOUT' &&
        (!body.cashDeliveryConfirmed || !body.paymentVerifiedManually)
      ) {
        sendJson(res, 400, { error: 'CASHOUT_CONFIRM_REQUIRED' });
        return;
      }

      const nowMs = Date.now();
      tx.status = newStatus;
      tx.adminUid = String(body.adminUid || '');
      tx.adminEmail = String(body.adminEmail || '');
      if (typeof body.cashDeliveryConfirmed === 'boolean') {
        tx.cashDeliveryConfirmed = body.cashDeliveryConfirmed;
      }
      if (typeof body.paymentVerifiedManually === 'boolean') {
        tx.paymentVerifiedManually = body.paymentVerifiedManually;
      }
      if (body.externalRef !== undefined) {
        tx.externalRef = String(body.externalRef).trim().slice(0, 100);
      }
      if (body.rejectReason !== undefined) {
        tx.rejectReason = String(body.rejectReason).trim().slice(0, 240);
      }
      tx.localUpdatedAtMs = nowMs;
      tx.cloudSynced = false;

      const isTerminal = TERMINAL_STATUSES.has(newStatus);
      if (store.activeTransactionId === txId && isTerminal) {
        store.lockStatus = 'IDLE';
        store.activeTransactionId = '';
        store.lastTransactionId = txId;
      }
      if (store.kioskStatus.transactionId === txId) {
        store.kioskStatus = {
          ...store.kioskStatus,
          lockActive: !isTerminal,
          status: newStatus,
          ...(body.rejectReason ? { rejectReason: String(body.rejectReason).trim().slice(0, 240) } : {}),
          updatedAtMs: nowMs,
        };
      }
      saveStore(store);

      broadcast('state', publicStateSnapshot());
      broadcast('transaction', { action: 'UPDATE', transaction: tx });
      sendJson(res, 200, { ok: true, transaction: tx });
      return;
    }

    // 6. Admin deletes erroneous transaction over LAN
    const delMatch = pathname.match(/^\/api\/transactions\/([a-zA-Z0-9_-]+)$/);
    if (req.method === 'DELETE' && delMatch) {
      if (!checkAdminKey(req)) {
        sendJson(res, 401, { error: 'INVALID_HUB_KEY' });
        return;
      }
      const txId = delMatch[1];
      store.transactions = store.transactions.filter((t) => t.transactionId !== txId);
      if (!store.deletedTransactionIds.includes(txId)) {
        store.deletedTransactionIds.push(txId);
      }
      if (store.activeTransactionId === txId) {
        store.lockStatus = 'IDLE';
        store.activeTransactionId = '';
      }
      if (store.kioskStatus.transactionId === txId) {
        store.kioskStatus = {
          lockActive: false,
          transactionId: '',
          serviceCategory: '',
          serviceTypeLabelBn: '',
          providerId: '',
          providerNameBn: '',
          providerColor: '#059669',
          maskedMobile: '',
          amount: 0,
          chargeRounded: 0,
          totalPayable: 0,
          cashPayoutAmount: 0,
          status: 'IDLE',
          updatedAtMs: Date.now(),
        };
      }
      saveStore(store);

      broadcast('state', publicStateSnapshot());
      broadcast('transaction', { action: 'DELETE', transactionId: txId });
      sendJson(res, 200, { ok: true });
      return;
    }

    // 7. Admin force unlock kiosk
    if (req.method === 'POST' && pathname === '/api/kiosk/unlock') {
      if (!checkAdminKey(req)) {
        sendJson(res, 401, { error: 'INVALID_HUB_KEY' });
        return;
      }
      store.lockStatus = 'IDLE';
      store.activeTransactionId = '';
      store.kioskStatus = {
        lockActive: false,
        transactionId: '',
        serviceCategory: '',
        serviceTypeLabelBn: '',
        providerId: '',
        providerNameBn: '',
        providerColor: '#059669',
        maskedMobile: '',
        amount: 0,
        chargeRounded: 0,
        totalPayable: 0,
        cashPayoutAmount: 0,
        status: 'IDLE',
        updatedAtMs: Date.now(),
      };
      saveStore(store);

      broadcast('state', publicStateSnapshot());
      sendJson(res, 200, { ok: true });
      return;
    }

    // 8. Admin mirrors latest Firestore catalog into LAN Hub
    if (req.method === 'POST' && pathname === '/api/catalog/sync') {
      if (!checkAdminKey(req)) {
        sendJson(res, 401, { error: 'INVALID_HUB_KEY' });
        return;
      }
      const body = await readJsonBody(req, 8 * 1024 * 1024);
      store.catalog = {
        ...body,
        syncedAtMs: Date.now(),
      };
      saveStore(store);

      broadcast('state', publicStateSnapshot());
      sendJson(res, 200, { ok: true });
      return;
    }

    // 9. Cloud Auto-Backup endpoints (Admin phone pulls unsynced & acknowledges)
    if (req.method === 'GET' && pathname === '/api/backup/pending') {
      if (!checkAdminKey(req)) {
        sendJson(res, 401, { error: 'INVALID_HUB_KEY' });
        return;
      }
      const pending = store.transactions
        .filter((t) => t.cloudSynced !== true)
        .map(sanitizeTransactionForBackup);
      sendJson(res, 200, {
        ok: true,
        transactions: pending,
        deletedTransactionIds: store.deletedTransactionIds,
      });
      return;
    }

    if (req.method === 'POST' && pathname === '/api/backup/ack') {
      if (!checkAdminKey(req)) {
        sendJson(res, 401, { error: 'INVALID_HUB_KEY' });
        return;
      }
      const body = await readJsonBody(req);
      const syncedIds = new Set(Array.isArray(body.transactionIds) ? body.transactionIds : []);
      const ackDeleted = new Set(
        Array.isArray(body.deletedTransactionIds) ? body.deletedTransactionIds : []
      );
      store.transactions.forEach((t) => {
        if (syncedIds.has(t.transactionId)) {
          t.cloudSynced = true;
        }
      });
      if (ackDeleted.size > 0) {
        store.deletedTransactionIds = store.deletedTransactionIds.filter(
          (id) => !ackDeleted.has(id)
        );
      }
      saveStore(store);

      broadcast('state', publicStateSnapshot());
      sendJson(res, 200, { ok: true, pendingBackupCount: getPendingBackupCount() });
      return;
    }

    // Static app fallback for router browser devices
    if (req.method === 'GET') {
      serveStatic(req, res, pathname);
      return;
    }

    sendJson(res, 404, { error: 'NOT_FOUND' });
  } catch (err) {
    console.error('LAN Hub Error:', err);
    sendJson(res, 500, { error: err instanceof Error ? err.message : 'SERVER_ERROR' });
  }
});

// Keep SSE connections alive through aggressive Android Wi-Fi power saving
setInterval(() => {
  for (const client of sseClients) {
    try {
      client.write(': ping\n\n');
    } catch {
      sseClients.delete(client);
    }
  }
}, 20000);

function getLanAddresses() {
  const results = [];
  const interfaces = os.networkInterfaces();
  for (const iface of Object.values(interfaces)) {
    if (!iface) continue;
    for (const info of iface) {
      if (info.family === 'IPv4' && !info.internal) {
        results.push(info.address);
      }
    }
  }
  return results;
}

server.listen(PORT, HOST, () => {
  const ips = getLanAddresses();
  console.log('\n=======================================================');
  console.log('  রুবাইয়া সেলফ-সার্ভিস — লোকাল ওয়াইফাই (LAN) হাব চালু!');
  console.log('=======================================================');
  if (ips.length > 0) {
    ips.forEach((ip) => console.log(`  হাব ঠিকানা (URL):  http://${ip}:${PORT}`));
  } else {
    console.log(`  হাব ঠিকানা (URL):  http://localhost:${PORT}`);
  }
  console.log(`  পেয়ারিং কোড (Key): ${store.pairingKey}`);
  console.log(`  ডাটা ফাইল:         ${STORE_PATH}`);
  console.log('=======================================================\n');
});
