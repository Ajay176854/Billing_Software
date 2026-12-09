const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');
const QRCode = require('qrcode');
const pino = require('pino');

let baileysPromise = null;
function loadBaileys() {
  if (!baileysPromise) {
    baileysPromise = import('@whiskeysockets/baileys');
  }
  return baileysPromise;
}

const app = express();
const PORT = process.env.WHATSAPP_PORT || 3001;
const ENGINE_VERSION = '7.2.0-v2';

app.use(cors());
app.use(express.json({ limit: '10mb' }));

function getSessionDir() {
  if (process.env.APPDATA) {
    const dir = path.join(process.env.APPDATA, 'MoiraLuxe', 'whatsapp_session');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    return dir;
  }
  const dir = path.join(__dirname, 'session');
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  return dir;
}

const SESSION_DIR = getSessionDir();

let sock = null;
let qrCodeDataUrl = null;
let qrRaw = null;
let connectionState = 'disconnected'; // 'disconnected' | 'connecting' | 'connected'
let connectedUser = { id: null, phone: null, name: null };
let lastError = null;
let reconnectTimer = null;
let isInitializing = false;

function isSocketReady() {
  return connectionState === 'connected' && Boolean(sock) && Boolean(sock.ws?.isOpen);
}

function scheduleReconnect(delayMs = 1500) {
  if (reconnectTimer) return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    initWhatsApp();
  }, delayMs);
}

function normalizePhone(phone) {
  let clean = String(phone || '').replace(/\D/g, '');
  if (clean.length === 11 && clean.startsWith('0')) {
    clean = clean.slice(1);
  }
  if (clean.length === 10) {
    clean = '91' + clean;
  }
  return clean;
}

async function waitForConnection(maxWaitMs = 8000) {
  const start = Date.now();
  while (Date.now() - start < maxWaitMs) {
    if (isSocketReady()) return true;
    await new Promise((r) => setTimeout(r, 400));
  }
  return isSocketReady();
}

async function initWhatsApp() {
  if (isInitializing) return;
  isInitializing = true;

  if (reconnectTimer) {
    clearTimeout(reconnectTimer);
    reconnectTimer = null;
  }
  if (sock) {
    try {
      sock.ev.removeAllListeners('connection.update');
      sock.ev.removeAllListeners('creds.update');
      sock.end(undefined);
    } catch (_) {}
    sock = null;
  }

  try {
    connectionState = 'connecting';
    const {
      default: makeWASocket,
      useMultiFileAuthState,
      DisconnectReason,
      fetchLatestBaileysVersion,
    } = await loadBaileys();

    const { state, saveCreds } = await useMultiFileAuthState(SESSION_DIR);
    let version = [2, 3000, 1057620564];
    try {
      const v = await fetchLatestBaileysVersion();
      if (v && v.version) version = v.version;
    } catch (_) {}

    sock = makeWASocket({
      version,
      auth: state,
      logger: pino({ level: 'warn' }),
      printQRInTerminal: false,
      browser: ['Moira Luxe Billing', 'Chrome', '1.0.0'],
      syncFullHistory: false,
      shouldSyncHistoryMessage: () => false,
      markOnlineOnConnect: false,
      connectTimeoutMs: 60000,
      defaultQueryTimeoutMs: 60000,
      keepAliveIntervalMs: 25000,
      retryRequestDelayMs: 2000,
    });

    sock.ev.on('creds.update', saveCreds);

    sock.ev.on('connection.update', async (update) => {
      const { connection, lastDisconnect, qr } = update;

      if (qr) {
        qrRaw = qr;
        try {
          qrCodeDataUrl = await QRCode.toDataURL(qr, { width: 300, margin: 2 });
          console.log('📲 QR Code generated successfully for scanning');
        } catch (e) {
          console.error('Failed to generate QR data URL:', e);
        }
        connectionState = 'disconnected';
      }

      if (connection === 'close') {
        const statusCode = lastDisconnect?.error?.output?.statusCode;
        const disconnectMsg = lastDisconnect?.error?.message || '';
        const isLoggedOut = statusCode === DisconnectReason.loggedOut;
        connectionState = 'disconnected';
        connectedUser = { id: null, phone: null, name: null };
        qrCodeDataUrl = null; // Clear stale QR immediately
        qrRaw = null;
        if (disconnectMsg || statusCode) {
          lastError = `Disconnected (code ${statusCode || 'unknown'}${disconnectMsg ? `: ${disconnectMsg}` : ''})`;
        }

        console.log(`WhatsApp connection closed (code: ${statusCode || 'unknown'}). isLoggedOut=${isLoggedOut} ${disconnectMsg}`);

        if (isLoggedOut) {
          console.log('WhatsApp logged out. Clearing session files...');
          clearSessionFiles();
          scheduleReconnect(2000);
        } else {
          console.log(`Reconnecting WhatsApp in 1.5s...`);
          scheduleReconnect(1500);
        }
      } else if (connection === 'open') {
        connectionState = 'connected';
        qrCodeDataUrl = null;
        qrRaw = null;
        lastError = null;

        const userJid = sock.user?.id || '';
        const phone = userJid.split(':')[0].replace(/\D/g, '');
        const name = sock.user?.name || 'Moira Luxe Billing';

        connectedUser = { id: userJid, phone, name };
        console.log(`✅ WhatsApp Connected successfully: +${phone} (${name})`);
      }
    });
  } catch (err) {
    console.error('Error in initWhatsApp:', err);
    connectionState = 'disconnected';
    lastError = err.message;
    scheduleReconnect(5000);
  } finally {
    isInitializing = false;
  }
}

function clearSessionFiles() {
  try {
    if (fs.existsSync(SESSION_DIR)) {
      fs.rmSync(SESSION_DIR, { recursive: true, force: true });
      fs.mkdirSync(SESSION_DIR, { recursive: true });
    }
  } catch (err) {
    console.error('Error clearing session files:', err);
  }
}

// 1. Status endpoint
app.get('/api/whatsapp/status', (req, res) => {
  // Detect silently dropped WebSocket before Baileys emits 'close'
  if (connectionState === 'connected' && (!sock || !sock.ws?.isOpen)) {
    connectionState = 'connecting';
    lastError = 'WhatsApp socket dropped, reconnecting...';
    scheduleReconnect(500);
  }
  const ready = isSocketReady();
  res.json({
    engineVersion: ENGINE_VERSION,
    connected: ready,
    state: ready ? 'connected' : connectionState,
    user: connectedUser,
    qr: qrCodeDataUrl,
    lastError: lastError,
  });
});

// 2. Disconnect / Unlink endpoint
app.post('/api/whatsapp/disconnect', async (req, res) => {
  try {
    if (sock) {
      await sock.logout().catch(() => {});
      sock.end(undefined);
    }
  } catch (err) {
    console.warn('Logout error (ignored):', err.message);
  }

  clearSessionFiles();
  connectionState = 'disconnected';
  connectedUser = { id: null, phone: null, name: null };
  qrCodeDataUrl = null;
  qrRaw = null;

  // Re-init to immediately provide a fresh QR code
  setTimeout(initWhatsApp, 1500);

  res.json({ success: true, message: 'WhatsApp session unlinked successfully' });
});

// 3. Force Refresh / Regenerate QR endpoint
app.post('/api/whatsapp/refresh-qr', async (req, res) => {
  try {
    if (connectionState === 'connected') {
      return res.json({ success: true, message: 'Already connected', connected: true });
    }
    if (sock) {
      try {
        sock.ev.removeAllListeners('connection.update');
        sock.ev.removeAllListeners('creds.update');
        sock.end(undefined);
      } catch (_) {}
      sock = null;
    }
    qrCodeDataUrl = null;
    qrRaw = null;
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    // Re-initialize immediately to generate a fresh QR
    setTimeout(initWhatsApp, 300);
    res.json({ success: true, message: 'Regenerating fresh QR code...' });
  } catch (err) {
    res.status(500).json({ success: false, error: err.message });
  }
});

// 4. Send text bill endpoint
app.post('/api/whatsapp/send', async (req, res) => {
  const { phone, message } = req.body;

  if (!phone || !message) {
    return res.status(400).json({ success: false, error: 'Phone and message are required' });
  }

  const cleanPhone = normalizePhone(phone);
  if (cleanPhone.length < 10) {
    return res.status(400).json({ success: false, error: 'Invalid phone number (enter 10-digit mobile number)' });
  }

  // If currently connecting/reconnecting or socket silently dropped, wait briefly or trigger reconnect
  if (!isSocketReady()) {
    if (connectionState === 'connected' || (connectionState === 'disconnected' && !qrRaw)) {
      scheduleReconnect(100);
    }
    const recovered = await waitForConnection(8000);
    if (!recovered) {
      return res.status(400).json({
        success: false,
        error: 'WhatsApp is not connected or is reconnecting. Wait a few seconds or reload QR in Settings.'
      });
    }
  }

  let targetJid = `${cleanPhone}@s.whatsapp.net`;

  try {
    // Verify number on WhatsApp and resolve canonical JID (handles PN/LID mapping)
    try {
      const checkResults = await sock.onWhatsApp(cleanPhone);
      if (Array.isArray(checkResults)) {
        if (checkResults.length === 0 || checkResults[0]?.exists === false) {
          return res.status(400).json({
            success: false,
            error: `Number +${cleanPhone} is not registered on WhatsApp`
          });
        }
        if (checkResults[0]?.jid) {
          targetJid = checkResults[0].jid;
        }
      }
    } catch (lookupErr) {
      console.warn(`onWhatsApp lookup warning for ${cleanPhone}:`, lookupErr?.message || lookupErr);
    }

    let result;
    try {
      result = await sock.sendMessage(targetJid, { text: message });
    } catch (firstErr) {
      const errMsg = String(firstErr?.message || firstErr || '');
      const isTransient = /closed|timed out|timeout|stream|socket|connection/i.test(errMsg);
      console.warn(`First send attempt failed for ${cleanPhone} (${errMsg}); checking retry...`);
      if (!isTransient) throw firstErr;

      if (!sock?.ws?.isOpen) {
        scheduleReconnect(200);
      }
      const reconnected = await waitForConnection(7000);
      if (!reconnected) throw firstErr;
      result = await sock.sendMessage(targetJid, { text: message });
    }

    console.log(`📤 Bill delivered to ${cleanPhone} (${targetJid})`);
    res.json({ success: true, messageId: result?.key?.id || null });
  } catch (err) {
    const errText = err?.message || 'Unknown WhatsApp delivery error';
    console.error(`Failed to send message to ${cleanPhone}:`, err);
    lastError = errText;
    res.status(500).json({ success: false, error: `WhatsApp send failed: ${errText}` });
  }
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(`🚀 Moira Luxe WhatsApp Engine listening on http://127.0.0.1:${PORT}`);
  initWhatsApp();
});
