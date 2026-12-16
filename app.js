/**
 * KIKES HUEVO PWA - Seccional Cauca (FANCOM 1 + FANCOM 2 + HOTRACO PALMAS)
 * Lee las 3 carpetas de Google Drive y almacena en SQLite (sql.js) optimizando por planta+fecha.
 */

const PLANTS = [
  {
    id: 'ALKA1',
    name: 'FANCOM 1',
    sheetTabName: 'ALKA_1',
    subtitle: 'Producción 1 (PX1) y Producción 2 (PX2)',
    rangeLabel: 'Galpones 1–20',
    minGalpon: 1,
    maxGalpon: 20,
    color: '#2563eb',
    defaultFolderId: '1YH-koHjnW_SowWWF5bG_2YjTrjn_CHGo',
    sections: [
      { key: 'PX1', title: 'Producción 1 · PX1', rangeLabel: '1–10', minGalpon: 1, maxGalpon: 10 },
      { key: 'PX2', title: 'Producción 2 · PX2', rangeLabel: '11–20', minGalpon: 11, maxGalpon: 20 }
    ]
  },
  {
    id: 'ALKA2',
    name: 'FANCOM 2',
    sheetTabName: 'ALKA_2',
    subtitle: 'Producción 3 · PX3',
    rangeLabel: 'Galpones 21–30',
    minGalpon: 21,
    maxGalpon: 30,
    color: '#f59e0b',
    defaultFolderId: '1pRKUndHR9qpDtfHAY__IIDChzHxxVUZl',
    sections: [
      { key: 'PX3', title: 'Producción 3 · PX3', rangeLabel: '21–30', minGalpon: 21, maxGalpon: 30 }
    ]
  },
  {
    id: 'PALMAS',
    name: 'HOTRACO PALMAS',
    sheetTabName: 'ALKA_PALMAS',
    subtitle: 'Producción Hotraco Palmas · PXPALMAS',
    rangeLabel: 'Galpones 1–8',
    minGalpon: 1,
    maxGalpon: 8,
    color: '#2e9e22',
    defaultFolderId: '14SYZeYfgcxoP-YxBFxTzGXkHW_Fhu1da',
    sections: [
      { key: 'PXPALMAS', title: 'Producción Hotraco Palmas', rangeLabel: '1–8', minGalpon: 1, maxGalpon: 8 }
    ]
  }
];

const CAUCA_CONSOLIDATED_FOLDER_ID = '1OlZQIeF3ud7EE0SxLg9J2tNJigyKxhAs';
const EGIPTO_AGES_SHEET_ID = '1MFOB0NtPVkNIaZytmyidxw8OWj1mb3H7ZHKs8_VxKX8';
const REQUIRED_SCOPE_VERSION = 'v2_sheets';
const AJUSTES_ALLOWED_EMAIL = 'andres.platarrueda@kikes.com.co';

const MQTT_TOPIC_DEFS = [
  { key: 'PX1', label: 'FANCOM 1 · PX1 (1–10)', plantId: 'ALKA1', minGalpon: 1, maxGalpon: 10, defaultTopic: '@/KIKES/ALKA1/PX1/CONTEO' },
  { key: 'PX2', label: 'FANCOM 1 · PX2 (11–20)', plantId: 'ALKA1', minGalpon: 11, maxGalpon: 20, defaultTopic: '@/KIKES/ALKA1/PX2/CONTEO' },
  { key: 'PX3', label: 'FANCOM 2 · PX3 (21–30)', plantId: 'ALKA2', minGalpon: 21, maxGalpon: 30, defaultTopic: '@/KIKES/ALKA2/PX3/CONTEO' },
  { key: 'PXPALMAS', label: 'HOTRACO PALMAS (1–8)', plantId: 'PALMAS', minGalpon: 1, maxGalpon: 8, defaultTopic: '@/KIKES/ALKAPALMAS/PXPALMAS/CONTEO' }
];

const DEFAULT_MQTT_BROKER = 'wss://broker.emqx.io:8084/mqtt';

const CONFIG = {
  CLIENT_ID: '830764017290-lhj433d1luv0okqfefs1maba7omrjjjj.apps.googleusercontent.com',
  SCOPES: 'https://www.googleapis.com/auth/drive.readonly https://www.googleapis.com/auth/spreadsheets.readonly https://www.googleapis.com/auth/userinfo.profile https://www.googleapis.com/auth/userinfo.email',
  STORAGE_KEYS: {
    AUTH_TOKEN: 'kikes_cauca_pwa_token',
    AUTH_EXPIRY: 'kikes_cauca_pwa_expiry',
    USER_INFO: 'kikes_cauca_pwa_user',
    SCOPE_VERSION: 'kikes_cauca_pwa_scope_ver',
    FOLDERS: 'kikes_cauca_pwa_folders',
    AUTO_REFRESH_MIN: 'kikes_cauca_pwa_refresh_min',
    LAST_SYNC: 'kikes_cauca_pwa_last_sync',
    HOY_SOURCE: 'kikes_cauca_pwa_hoy_source',
    MQTT_CFG: 'kikes_cauca_pwa_mqtt_cfg',
    MQTT_TODAY: 'kikes_cauca_pwa_mqtt_today'
  }
};

function loadSavedFolders() {
  localStorage.removeItem(CONFIG.STORAGE_KEYS.FOLDERS);
  return {
    ALKA1: PLANTS[0].defaultFolderId,
    ALKA2: PLANTS[1].defaultFolderId,
    PALMAS: PLANTS[2].defaultFolderId
  };
}

function loadSavedMqttCfg() {
  let enabled = true;
  try {
    const saved = JSON.parse(localStorage.getItem(CONFIG.STORAGE_KEYS.MQTT_CFG) || '{}');
    enabled = saved.enabled !== false;
  } catch {
    enabled = true;
  }
  localStorage.setItem(CONFIG.STORAGE_KEYS.MQTT_CFG, JSON.stringify({ enabled }));
  return {
    enabled,
    brokerUrl: DEFAULT_MQTT_BROKER,
    topics: {
      PX1: MQTT_TOPIC_DEFS[0].defaultTopic,
      PX2: MQTT_TOPIC_DEFS[1].defaultTopic,
      PX3: MQTT_TOPIC_DEFS[2].defaultTopic,
      PXPALMAS: MQTT_TOPIC_DEFS[3].defaultTopic
    }
  };
}

function loadSavedHoySource() {
  const s = localStorage.getItem(CONFIG.STORAGE_KEYS.HOY_SOURCE);
  return s === 'mqtt' || s === 'drive' || s === 'auto' ? s : 'auto';
}

const VALID_AUTO_REFRESH_MIN = new Set([0, 5, 10, 15, 30, 60, 240, 480, 1440]);

function loadSavedAutoRefreshMin() {
  const raw = localStorage.getItem(CONFIG.STORAGE_KEYS.AUTO_REFRESH_MIN);
  if (raw === null || raw === '') return 0;
  const parsed = parseInt(raw, 10);
  if (VALID_AUTO_REFRESH_MIN.has(parsed)) return parsed;
  localStorage.removeItem(CONFIG.STORAGE_KEYS.AUTO_REFRESH_MIN);
  return 0;
}

const State = {
  accessToken: localStorage.getItem(CONFIG.STORAGE_KEYS.AUTH_TOKEN) || null,
  tokenExpiry: parseInt(localStorage.getItem(CONFIG.STORAGE_KEYS.AUTH_EXPIRY) || '0', 10),
  userInfo: JSON.parse(localStorage.getItem(CONFIG.STORAGE_KEYS.USER_INFO) || 'null'),
  folders: loadSavedFolders(),
  autoRefreshMin: loadSavedAutoRefreshMin(),
  hoySource: loadSavedHoySource(),
  mqttCfg: loadSavedMqttCfg(),

  selectedPlant: 'TODAS',
  isSyncing: false,
  chart: null,
  autoRefreshTimer: null,
  filteredRows: [],

  // Datos en vivo recibidos hoy por MQTT (Map<'PX1'|'PX2'|'PX3'|'PXPALMAS', slot>)
  mqttDataByKey: new Map(),
  recentMqttChanges: new Map(),
  lastMqttTopicLabel: null,
  mqttState: 'offline',

  // Caché temporal de lecturas del libro Egipto (por galpón 1..30)
  egiptoAgesCache: null,
  isValidatingAges: false
};

let gisTokenClient = null;
let mqttClient = null;

// =============================================================================
// INICIALIZACIÓN
// =============================================================================
document.addEventListener('DOMContentLoaded', async () => {
  initServiceWorker();
  initEventListeners();
  applyPreset('7d', false);
  populateGalponFilter();
  initChart();
  loadMqttCacheIntoMemory();
  syncHoySourceButtons();
  updateUserUI();

  try {
    await CaucaSQLite.init();
    renderAllFromSqlite();
  } catch (err) {
    console.error('Error SQLite:', err);
    showToast('Error iniciando SQLite: ' + err.message, 'error');
  }

  connectMqttClient();

  const hasHash = await checkUrlHashToken();
  if (!hasHash) {
    const scopeOk = localStorage.getItem(CONFIG.STORAGE_KEYS.SCOPE_VERSION) === REQUIRED_SCOPE_VERSION;
    if (State.accessToken && !scopeOk) {
      logoutGoogle();
    } else if (State.accessToken && Date.now() < State.tokenExpiry) {
      updateUserUI();
      refreshUserInfoInBackground();
      hideLoginModal();
      syncCaucaFromDrive(false);
    } else {
      showLoginModal();
    }
  }

  restartAutoRefreshTimer();
  setInterval(updateAllPlantFreshnessLeds, 15000);
});

function initServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  const hadController = !!navigator.serviceWorker.controller;
  let reloading = false;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloading) return;
    reloading = true;
    window.location.reload();
  });

  navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' }).then((reg) => {
    reg.update().catch(() => {});
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') reg.update().catch(() => {});
    });
  }).catch((e) => console.warn('SW warning:', e));
}

function getLocalDateStr(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function cleanFolderId(raw) {
  if (!raw) return '';
  const s = String(raw).trim();
  const idx = s.toLowerCase().indexOf('/folders/');
  if (idx >= 0) return s.slice(idx + 9).split(/[?/#&]/)[0].trim();
  return s.replace(/^[/\\]+|[/\\]+$/g, '');
}

function getPlantConfig(plantaId) {
  return PLANTS.find((p) => p.id === plantaId) || PLANTS[0];
}

function getPlantDisplayName(plantaId) {
  return PLANTS.find((p) => p.id === plantaId)?.name || String(plantaId || '');
}

// =============================================================================
// GOOGLE OAUTH2 (GIS)
// =============================================================================
function initGisAuthClient() {
  if (typeof google !== 'undefined' && google.accounts?.oauth2) {
    gisTokenClient = google.accounts.oauth2.initTokenClient({
      client_id: CONFIG.CLIENT_ID,
      scope: CONFIG.SCOPES,
      callback: async (tokenRes) => {
        if (tokenRes.error) {
          showToast('Error Google Auth: ' + tokenRes.error, 'error');
          return;
        }
        if (tokenRes.access_token) {
          State.accessToken = tokenRes.access_token;
          State.tokenExpiry = Date.now() + (parseInt(tokenRes.expires_in || '3600', 10) * 1000) - 60000;
          localStorage.setItem(CONFIG.STORAGE_KEYS.AUTH_TOKEN, State.accessToken);
          localStorage.setItem(CONFIG.STORAGE_KEYS.AUTH_EXPIRY, State.tokenExpiry.toString());
          localStorage.setItem(CONFIG.STORAGE_KEYS.SCOPE_VERSION, REQUIRED_SCOPE_VERSION);
          await fetchUserInfoAndSync();
        }
      }
    });
  }
}

function loginWithGoogle() {
  if (!gisTokenClient) initGisAuthClient();
  const promptMode = localStorage.getItem(CONFIG.STORAGE_KEYS.SCOPE_VERSION) === REQUIRED_SCOPE_VERSION
    ? 'select_account'
    : 'consent select_account';
  if (gisTokenClient) {
    gisTokenClient.requestAccessToken({ prompt: promptMode });
  } else {
    const redirectUri = window.location.origin + window.location.pathname;
    const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?` +
      `client_id=${encodeURIComponent(CONFIG.CLIENT_ID)}` +
      `&redirect_uri=${encodeURIComponent(redirectUri)}` +
      `&response_type=token` +
      `&scope=${encodeURIComponent(CONFIG.SCOPES)}` +
      `&prompt=${encodeURIComponent(promptMode)}`;
    window.location.href = authUrl;
  }
}

async function checkUrlHashToken() {
  const hash = window.location.hash.substring(1);
  if (!hash) return false;
  const params = new URLSearchParams(hash);
  const token = params.get('access_token');
  const expiresIn = parseInt(params.get('expires_in') || '3600', 10);
  if (!token) return false;

  State.accessToken = token;
  State.tokenExpiry = Date.now() + (expiresIn * 1000) - 60000;
  localStorage.setItem(CONFIG.STORAGE_KEYS.AUTH_TOKEN, State.accessToken);
  localStorage.setItem(CONFIG.STORAGE_KEYS.AUTH_EXPIRY, State.tokenExpiry.toString());
  localStorage.setItem(CONFIG.STORAGE_KEYS.SCOPE_VERSION, REQUIRED_SCOPE_VERSION);
  window.history.replaceState(null, '', window.location.pathname);

  await fetchUserInfoAndSync();
  return true;
}

async function fetchUserInfoAndSync() {
  try {
    const res = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${State.accessToken}` }
    });
    if (res.ok) {
      State.userInfo = await res.json();
      localStorage.setItem(CONFIG.STORAGE_KEYS.USER_INFO, JSON.stringify(State.userInfo));
    }
  } catch { }
  updateUserUI();
  hideLoginModal();
  showToast('Sesión Google iniciada', 'success');
  syncCaucaFromDrive(false);
}

function logoutGoogle() {
  State.accessToken = null;
  State.tokenExpiry = 0;
  State.userInfo = null;
  localStorage.removeItem(CONFIG.STORAGE_KEYS.AUTH_TOKEN);
  localStorage.removeItem(CONFIG.STORAGE_KEYS.AUTH_EXPIRY);
  localStorage.removeItem(CONFIG.STORAGE_KEYS.USER_INFO);
  updateUserUI();
  showLoginModal();
}

function showLoginModal() {
  document.getElementById('loginOverlay')?.classList.remove('hidden');
}

function hideLoginModal() {
  document.getElementById('loginOverlay')?.classList.add('hidden');
}

function canAccessAjustes() {
  const hasValidToken = !!(State.accessToken && Date.now() < State.tokenExpiry);
  if (!hasValidToken) return false;
  const email = String(State.userInfo?.email || '').trim().toLowerCase();
  return email === AJUSTES_ALLOWED_EMAIL;
}

function refreshUserInfoInBackground() {
  if (!State.accessToken || Date.now() >= State.tokenExpiry || State.userInfo?.email) return;
  fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
    headers: { Authorization: `Bearer ${State.accessToken}` }
  }).then((r) => (r.ok ? r.json() : null)).then((u) => {
    if (u && u.email) {
      State.userInfo = u;
      localStorage.setItem(CONFIG.STORAGE_KEYS.USER_INFO, JSON.stringify(u));
      updateUserUI();
    }
  }).catch(() => {});
}

function updateUserUI() {
  const allowAjustes = canAccessAjustes();
  const btnAjustes = document.getElementById('btnTabAjustes') || document.querySelector('.tab-btn[data-tab="tabAjustes"]');
  const tabAjustes = document.getElementById('tabAjustes');
  if (btnAjustes) btnAjustes.classList.toggle('hidden', !allowAjustes);
  if (!allowAjustes && tabAjustes && (!tabAjustes.classList.contains('hidden') || btnAjustes?.classList.contains('active-tab'))) {
    document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active-tab'));
    document.querySelectorAll('.tab-content').forEach((c) => c.classList.add('hidden'));
    document.querySelector('.tab-btn[data-tab="tabEnVivo"]')?.classList.add('active-tab');
    document.getElementById('tabEnVivo')?.classList.remove('hidden');
  }

  const email = State.userInfo?.email || 'Sin sesión';
  const name = State.userInfo?.name || email;
  document.getElementById('lblUserEmail').textContent = email;
  document.getElementById('userAvatar').textContent = name.charAt(0).toUpperCase();
  document.getElementById('settingsUserEmail').textContent = email;
  document.getElementById('inputFolderAlka1').value = State.folders.ALKA1;
  document.getElementById('inputFolderAlka2').value = State.folders.ALKA2;
  document.getElementById('inputFolderPalmas').value = State.folders.PALMAS;
  const inCaucaCons = document.getElementById('inputFolderCaucaConsolidado');
  if (inCaucaCons) inCaucaCons.value = CAUCA_CONSOLIDATED_FOLDER_ID;
  document.getElementById('inputAutoRefreshMin').value = State.autoRefreshMin;

  const lastSync = localStorage.getItem(CONFIG.STORAGE_KEYS.LAST_SYNC);
  document.getElementById('settingsLastSync').textContent =
    'Última sincronización: ' + (lastSync ? new Date(lastSync).toLocaleString() : '--');

  const chkMqtt = document.getElementById('chkMqttEnabled');
  if (chkMqtt) chkMqtt.checked = !!State.mqttCfg.enabled;
  const inBroker = document.getElementById('inputMqttBroker');
  if (inBroker) inBroker.value = State.mqttCfg.brokerUrl;
  const inPx1 = document.getElementById('inputMqttTopicPx1');
  if (inPx1) inPx1.value = State.mqttCfg.topics.PX1;
  const inPx2 = document.getElementById('inputMqttTopicPx2');
  if (inPx2) inPx2.value = State.mqttCfg.topics.PX2;
  const inPx3 = document.getElementById('inputMqttTopicPx3');
  if (inPx3) inPx3.value = State.mqttCfg.topics.PX3;
  const inPalmas = document.getElementById('inputMqttTopicPalmas');
  if (inPalmas) inPalmas.value = State.mqttCfg.topics.PXPALMAS;

  renderMqttDebugList();
}

// =============================================================================
// SUSCRIPCIÓN MQTT EN TIEMPO REAL (SOLO DÍA ACTUAL)
// =============================================================================
function loadMqttCacheIntoMemory() {
  try {
    const raw = JSON.parse(localStorage.getItem(CONFIG.STORAGE_KEYS.MQTT_TODAY) || '{}');
    const todayStr = getLocalDateStr();
    State.mqttDataByKey.clear();
    for (const def of MQTT_TOPIC_DEFS) {
      const slot = raw[def.key];
      if (slot && slot.fecha === todayStr && slot.valuesObj) {
        const valuesByNum = {};
        const prevValuesByNum = {};
        let total = 0;
        for (let n = def.minGalpon; n <= def.maxGalpon; n++) {
          const val = Number(slot.valuesObj[n] || 0);
          valuesByNum[n] = val;
          total += val;
          const prevVal = Number(slot.prevValuesObj?.[n] || 0);
          if (prevVal > 0) prevValuesByNum[n] = prevVal;
        }
        State.mqttDataByKey.set(def.key, {
          fecha: todayStr,
          valuesByNum,
          prevValuesByNum,
          updatedAtByNum: slot.updatedAtByNum || {},
          total,
          raw: slot.raw || '',
          receivedAt: slot.receivedAt || null,
          isRetained: !!slot.isRetained,
          payloadFormat: slot.payloadFormat || 'raw',
          topic: slot.topic || State.mqttCfg.topics[def.key]
        });
      }
    }
  } catch {
    State.mqttDataByKey.clear();
  }
}

function persistMqttCache() {
  const todayStr = getLocalDateStr();
  const obj = {};
  for (const [key, slot] of State.mqttDataByKey.entries()) {
    if (slot.fecha === todayStr) {
      obj[key] = {
        fecha: slot.fecha,
        valuesObj: slot.valuesByNum,
        prevValuesObj: slot.prevValuesByNum || {},
        updatedAtByNum: slot.updatedAtByNum || {},
        raw: slot.raw,
        receivedAt: slot.receivedAt,
        isRetained: !!slot.isRetained,
        payloadFormat: slot.payloadFormat || 'raw',
        topic: slot.topic
      };
    }
  }
  localStorage.setItem(CONFIG.STORAGE_KEYS.MQTT_TODAY, JSON.stringify(obj));
}

function setMqttVisual(state, label) {
  State.mqttState = state;
  const dot = document.getElementById('mqttDot');
  const lbl = document.getElementById('lblMqttEstado');
  if (dot) {
    dot.classList.remove('online', 'connecting', 'offline');
    dot.classList.add(state);
  }
  if (lbl && label) lbl.textContent = label;
  if (typeof updateAllPlantFreshnessLeds === 'function') {
    updateAllPlantFreshnessLeds();
  }
}

function flashMqttDot() {
  const dot = document.getElementById('mqttDot');
  if (!dot) return;
  dot.classList.add('flash');
  setTimeout(() => dot.classList.remove('flash'), 650);
}

function disconnectMqttClient() {
  if (mqttClient) {
    try {
      mqttClient.removeAllListeners();
      mqttClient.end(true);
    } catch { }
    mqttClient = null;
  }
}

function connectMqttClient() {
  disconnectMqttClient();

  if (!State.mqttCfg.enabled) {
    setMqttVisual('offline', 'LIVE apagado');
    renderMqttDebugList();
    return;
  }

  if (typeof mqtt === 'undefined' || typeof mqtt.connect !== 'function') {
    setMqttVisual('offline', 'LIVE lib no cargada');
    return;
  }

  const brokerUrl = State.mqttCfg.brokerUrl || DEFAULT_MQTT_BROKER;
  const topics = Array.from(new Set(
    MQTT_TOPIC_DEFS.map((d) => State.mqttCfg.topics[d.key]).filter(Boolean)
  ));
  if (topics.length === 0) {
    setMqttVisual('offline', 'LIVE sin tópicos');
    return;
  }

  setMqttVisual('connecting', 'LIVE: Conectando...');

  mqttClient = mqtt.connect(brokerUrl, {
    clientId: 'KIKES_CAUCA_PWA_' + Math.random().toString(16).slice(2, 8),
    clean: true,
    reconnectPeriod: 5000,
    connectTimeout: 12000
  });

  mqttClient.on('connect', () => {
    mqttClient.subscribe(topics, { qos: 0 }, (err) => {
      if (err) {
        setMqttVisual('offline', 'LIVE: Error suscr.');
        return;
      }
      updateMqttStatusLabel();
    });
  });

  mqttClient.on('reconnect', () => setMqttVisual('connecting', 'LIVE: Reconectando...'));
  mqttClient.on('close', () => {
    if (State.mqttCfg.enabled) setMqttVisual('connecting', 'LIVE: Esperando red');
  });
  mqttClient.on('error', () => setMqttVisual('offline', 'LIVE: Error conexión'));
  mqttClient.on('message', (topic, payloadBuffer, packet) => {
    handleIncomingMqttMessage(topic, payloadBuffer ? payloadBuffer.toString() : '', !!packet?.retain);
  });
}

function parseMqttPayload(payloadStr) {
  const s = String(payloadStr || '').trim();
  if (!s) return { raw: '', timestampIso: null, format: 'empty' };
  if (s.startsWith('{')) {
    try {
      const obj = JSON.parse(s);
      if (obj && obj.value !== undefined && obj.value !== null) {
        const rawVal = String(obj.value).trim();
        const rawTs = obj.timestamp ?? obj.ts ?? obj.fechaHora ?? null;
        let timestampIso = null;
        if (rawTs) {
          const parsedMs = Date.parse(String(rawTs));
          if (Number.isFinite(parsedMs) && parsedMs > 0) {
            timestampIso = new Date(parsedMs).toISOString();
          }
        }
        return { raw: rawVal, timestampIso, format: 'json' };
      }
    } catch { }
  }
  return { raw: s, timestampIso: null, format: 'raw' };
}

function handleIncomingMqttMessage(topic, payloadStr, isRetained = false) {
  const matchingDefs = MQTT_TOPIC_DEFS.filter((d) => State.mqttCfg.topics[d.key] === topic);
  if (matchingDefs.length === 0) return;

  const parsedPayload = parseMqttPayload(payloadStr);
  const raw = parsedPayload.raw;
  if (!raw) return;

  const parts = raw.split(/[|,;]/).map((p) => p.trim());
  if (parts.length === 0) return;

  const todayStr = getLocalDateStr();
  if (parsedPayload.timestampIso) {
    const msgDateStr = getLocalDateStr(new Date(parsedPayload.timestampIso));
    if (msgDateStr !== todayStr) {
      // Mensaje retenido de un día anterior: no cargarlo como producción de hoy
      return;
    }
  }
  const nowIso = new Date().toISOString();
  const effectiveTs = parsedPayload.timestampIso || nowIso;
  let anyChanged = false;
  const changedPlantIds = new Set();

  for (const def of matchingDefs) {
    const prevSlot = State.mqttDataByKey.get(def.key);
    const sameDayPrev = prevSlot && prevSlot.fecha === todayStr ? prevSlot : null;
    const expectedCount = def.maxGalpon - def.minGalpon + 1;
    const valuesByNum = {};
    let total = 0;

    for (let i = 0; i < expectedCount; i++) {
      const galponNum = def.minGalpon + i;
      const cell = parts[i] !== undefined ? parts[i].replace(/[^\d-]/g, '') : '0';
      const val = parseInt(cell, 10) || 0;
      valuesByNum[galponNum] = val;
      total += val;
    }

    const sameAllValues = !!sameDayPrev && (
      sameDayPrev.raw === raw ||
      Array.from({ length: expectedCount }, (_, idx) => def.minGalpon + idx)
        .every((n) => Number(sameDayPrev.valuesByNum?.[n] ?? NaN) === Number(valuesByNum[n]))
    );

    if (sameAllValues) {
      // El valor completo no cambió: conservar intactas todas las horas (tópico, galpones y LEDs)
      continue;
    }

    const updatedAtByNum = {};
    const prevValuesByNum = {};
    for (let i = 0; i < expectedCount; i++) {
      const galponNum = def.minGalpon + i;
      const val = valuesByNum[galponNum];
      const hasPrevEntry = !!sameDayPrev && sameDayPrev.valuesByNum?.[galponNum] !== undefined;
      const prevVal = hasPrevEntry ? Number(sameDayPrev.valuesByNum[galponNum] || 0) : null;
      if (!sameDayPrev || prevVal !== val) {
        updatedAtByNum[galponNum] = effectiveTs;
        if (sameDayPrev) {
          State.recentMqttChanges.set(`${def.plantId}|${galponNum}`, Date.now());
          if (hasPrevEntry && prevVal > 0) {
            prevValuesByNum[galponNum] = prevVal;
          }
        }
      } else {
        updatedAtByNum[galponNum] = sameDayPrev.updatedAtByNum?.[galponNum] || sameDayPrev.receivedAt || effectiveTs;
        const storedPrev = Number(sameDayPrev.prevValuesByNum?.[galponNum] || 0);
        if (storedPrev > 0) {
          prevValuesByNum[galponNum] = storedPrev;
        }
      }
    }

    State.mqttDataByKey.set(def.key, {
      fecha: todayStr,
      valuesByNum,
      prevValuesByNum,
      updatedAtByNum,
      total,
      raw,
      receivedAt: effectiveTs,
      isRetained,
      payloadFormat: parsedPayload.format,
      topic
    });
    State.lastMqttTopicLabel = def.label;
    anyChanged = true;
    changedPlantIds.add(def.plantId);
  }

  if (anyChanged) {
    persistMqttCache();
    flashMqttDot();
    updateMqttStatusLabel();
    renderAllFromSqlite();
    setTimeout(() => {
      const cutoff = Date.now() - 5500;
      let cleaned = false;
      for (const [k, ts] of State.recentMqttChanges.entries()) {
        if (ts <= cutoff) {
          State.recentMqttChanges.delete(k);
          cleaned = true;
        }
      }
      if (cleaned) renderMonitorView();
    }, 5800);
  }
}

function updateMqttStatusLabel() {
  const todayStr = getLocalDateStr();
  let receivedCount = 0;
  let latestIso = null;
  let latestLabel = '';

  for (const def of MQTT_TOPIC_DEFS) {
    const slot = State.mqttDataByKey.get(def.key);
    if (slot && slot.fecha === todayStr) {
      receivedCount++;
      if (slot.receivedAt && (!latestIso || slot.receivedAt > latestIso)) {
        latestIso = slot.receivedAt;
        latestLabel = def.label;
      }
    }
  }

  if (mqttClient && mqttClient.connected) {
    const labelName = latestLabel ? latestLabel.split('(')[0].trim() : (State.lastMqttTopicLabel ? State.lastMqttTopicLabel.split('(')[0].trim() : '');
    const timePart = latestIso
      ? ` · ${labelName ? labelName + ' ' : ''}${new Date(latestIso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
      : '';
    setMqttVisual('online', `LIVE: ${receivedCount}/${MQTT_TOPIC_DEFS.length}${timePart}`);
  } else if (State.mqttCfg.enabled) {
    setMqttVisual('connecting', `LIVE (${receivedCount}/${MQTT_TOPIC_DEFS.length})`);
  } else {
    setMqttVisual('offline', 'LIVE apagado');
  }

  renderMqttDebugList();
}

function renderMqttDebugList() {
  const el = document.getElementById('mqttDebugList');
  if (!el) return;
  const todayStr = getLocalDateStr();

  el.innerHTML = MQTT_TOPIC_DEFS.map((def) => {
    const topic = State.mqttCfg.topics[def.key] || def.defaultTopic;
    const slot = State.mqttDataByKey.get(def.key);
    const activeToday = slot && slot.fecha === todayStr;
    const hora = activeToday && slot.receivedAt
      ? new Date(slot.receivedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
      : 'Sin datos hoy';
    const rawPreview = activeToday ? `${slot.raw} (= ${slot.total.toLocaleString()})` : '--';

    return `
      <div class="mqtt-dbg-row">
        <div class="mqtt-dbg-top">
          <span>${escapeHtml(def.label)}</span>
          <span>${escapeHtml(hora)}</span>
        </div>
        <div class="mqtt-dbg-val">${escapeHtml(topic)}</div>
        <div class="mqtt-dbg-val">${escapeHtml(rawPreview)}</div>
      </div>
    `;
  }).join('');
}

function syncHoySourceButtons() {
  document.querySelectorAll('#hoySourceSeg .mseg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.source === State.hoySource);
  });
}

// =============================================================================
// SINCRONIZACIÓN DRIVE (3 PLANTAS CAUCA -> SQLITE)
// =============================================================================
function parseIsoMs(iso) {
  if (!iso) return 0;
  const ms = new Date(iso).getTime();
  return Number.isFinite(ms) ? ms : 0;
}

async function googleApiFetchJson(url) {
  const res = await fetch(url, {
    headers: { Authorization: `Bearer ${State.accessToken}` }
  });
  if (res.status === 401) throw new Error('AUTH_EXPIRED');
  if (!res.ok) {
    const txt = await res.text();
    if (res.status === 403 && (/insufficient authentication scopes|ACCESS_TOKEN_SCOPE_INSUFFICIENT|insufficientPermissions/i.test(txt))) {
      throw new Error('SCOPE_UPGRADE_REQUIRED');
    }
    throw new Error(`HTTP ${res.status}: ${txt}`);
  }
  return res.json();
}

async function driveListByQuery(q, fields = 'nextPageToken,files(id,name,mimeType,modifiedTime)') {
  const files = [];
  let pageToken = null;
  do {
    let url = `https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=${encodeURIComponent(fields)}&orderBy=name desc&pageSize=1000&supportsAllDrives=true&includeItemsFromAllDrives=true`;
    if (pageToken) url += `&pageToken=${encodeURIComponent(pageToken)}`;
    const data = await googleApiFetchJson(url);
    if (Array.isArray(data.files)) files.push(...data.files);
    pageToken = data.nextPageToken || null;
  } while (pageToken);
  return files;
}

async function listDriveFilesInFolder(folderId, _accessToken = null) {
  const q = `'${folderId}' in parents and mimeType != 'application/vnd.google-apps.folder' and trashed=false`;
  return driveListByQuery(q, 'nextPageToken,files(id,name,modifiedTime)');
}

async function listCaucaConsolidatedSheets() {
  const rootFolders = await driveListByQuery(
    `'${CAUCA_CONSOLIDATED_FOLDER_ID}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed=false`,
    'nextPageToken,files(id,name)'
  );
  const yearFolders = rootFolders.filter((f) => /^\d{4}$/.test(String(f.name || '').trim()));
  const byMonthKey = new Map();

  for (const yf of yearFolders) {
    const yearStr = String(yf.name).trim();
    const sheets = await driveListByQuery(
      `'${yf.id}' in parents and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed=false`,
      'nextPageToken,files(id,name,modifiedTime)'
    );

    for (const f of sheets) {
      const m = String(f.name || '').trim().match(/^(?:Consolidado_)?CAUCA_(\d{4})_(\d{2})$/);
      if (!m || m[1] !== yearStr) continue;
      const monthNum = parseInt(m[2], 10);
      if (monthNum < 1 || monthNum > 12) continue;

      const monthKey = `${m[1]}-${m[2]}`;
      const expectedName = `CAUCA_${m[1]}_${m[2]}`;
      const prev = byMonthKey.get(monthKey);
      if (!prev || f.name === expectedName) {
        byMonthKey.set(monthKey, {
          year: m[1],
          mm: m[2],
          monthNum,
          monthKey,
          sheet: f
        });
      }
    }
  }

  return Array.from(byMonthKey.values()).sort((a, b) => a.monthKey.localeCompare(b.monthKey));
}

function extractDateFromFileName(fileName) {
  const m = String(fileName).match(/(\d{4})(\d{2})(\d{2})\.csv$/i);
  if (!m) return null;
  return `${m[1]}-${m[2]}-${m[3]}`;
}

function splitCsvLine(line) {
  const out = [];
  let cur = '';
  let inQ = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') inQ = !inQ;
    else if (ch === ',' && !inQ) { out.push(cur); cur = ''; }
    else cur += ch;
  }
  out.push(cur);
  return out;
}

/**
 * Normaliza los galpones de un día-planta al esquema canónico (minGalpon..maxGalpon),
 * garantizando idénticas filas y totales ya sea desde CSV individual o desde CAUCA_YYYY_MM.
 */
function normalizePlantDayRows(plant, rawRows) {
  const byNum = new Map();
  for (const r of (rawRows || [])) {
    const num = Number(r.numeroGalpon);
    if (!Number.isFinite(num)) continue;
    byNum.set(num, {
      numeroGalpon: num,
      codigoGalpon: String(r.codigoGalpon || '').trim() || `GALPON${num}`,
      nombreGalpon: String(r.nombreGalpon || '').trim() || `Galpón ${num}`,
      totalProduccion: Number(r.totalProduccion || 0)
    });
  }

  const galpones = [];
  const used = new Set();
  if (plant && Number.isFinite(plant.minGalpon) && Number.isFinite(plant.maxGalpon)) {
    for (let n = plant.minGalpon; n <= plant.maxGalpon; n++) {
      used.add(n);
      const found = byNum.get(n);
      galpones.push(found || {
        numeroGalpon: n,
        codigoGalpon: `GALPON${n}`,
        nombreGalpon: `Galpón ${n}`,
        totalProduccion: 0
      });
    }
  }

  for (const [n, row] of byNum.entries()) {
    if (!used.has(n)) galpones.push(row);
  }

  galpones.sort((a, b) => a.numeroGalpon - b.numeroGalpon);
  const totalPlanta = galpones.reduce((acc, g) => acc + Number(g.totalProduccion || 0), 0);
  return { galpones, totalPlanta };
}

function areDayRowsIdentical(sqliteRows, normalizedGalpones) {
  if (!Array.isArray(sqliteRows) || sqliteRows.length === 0) return false;
  if (sqliteRows.length !== normalizedGalpones.length) return false;

  const sqlByNum = new Map(sqliteRows.map((r) => [Number(r.numero_galpon), Number(r.total_produccion || 0)]));
  for (const g of normalizedGalpones) {
    if (!sqlByNum.has(g.numeroGalpon)) return false;
    if (sqlByNum.get(g.numeroGalpon) !== Number(g.totalProduccion || 0)) return false;
  }
  return true;
}

function parseProductionCsv(csvText, plant = null) {
  const clean = csvText.replace(/^\uFEFF/, '');
  const lines = clean.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length <= 1) return { galpones: [], totalPlanta: 0 };

  const galpones = [];
  let totalPlanta = null;

  for (let i = 1; i < lines.length; i++) {
    const cols = splitCsvLine(lines[i]);
    if (cols.length < 5) continue;

    const gCol = String(cols[1]).trim().toUpperCase();
    const codigo = String(cols[2]).trim();
    const nombre = String(cols[3]).trim();
    const val = parseInt(String(cols[4]).replace(/[^\d-]/g, ''), 10) || 0;

    if (gCol === 'TOTAL' || codigo === 'TOTAL') {
      totalPlanta = val;
    } else {
      const num = parseInt(gCol, 10);
      if (!isNaN(num)) {
        galpones.push({
          numeroGalpon: num,
          codigoGalpon: codigo || `GALPON${num}`,
          nombreGalpon: nombre || `Galpón ${num}`,
          totalProduccion: val
        });
      }
    }
  }

  if (plant) {
    return normalizePlantDayRows(plant, galpones);
  }

  galpones.sort((a, b) => a.numeroGalpon - b.numeroGalpon);
  if (totalPlanta === null) {
    totalPlanta = galpones.reduce((acc, g) => acc + g.totalProduccion, 0);
  }
  return { galpones, totalPlanta };
}

function parseCaucaTabDays(plant, yearStr, mmStr, rows, todayStr) {
  if (!Array.isArray(rows) || rows.length < 2) return [];

  const headers = rows[0] || [];
  const dayCols = [];
  for (let c = 2; c < headers.length; c++) {
    const m = String(headers[c] || '').trim().match(/^(\d{2})\/\d{2}$/);
    if (!m) continue;
    const dayNum = parseInt(m[1], 10);
    if (dayNum < 1 || dayNum > 31) continue;
    const fecha = `${yearStr}-${mmStr}-${String(dayNum).padStart(2, '0')}`;
    if (fecha >= todayStr) continue;
    dayCols.push({ colIdx: c, fecha, hasAnyNumeric: false, rawRows: [] });
  }
  if (dayCols.length === 0) return [];

  for (let r = 1; r < rows.length; r++) {
    const row = rows[r] || [];
    const col0 = String(row[0] || '').trim();
    const code = String(row[1] || '').trim().toUpperCase();
    if (code === 'TOTAL' || col0.toUpperCase().startsWith('TOTAL')) continue;

    const gm = code.match(/^GALPON(\d+)$/) || col0.match(/(\d+)/);
    if (!gm) continue;
    const gNum = parseInt(gm[1], 10);
    if (gNum < plant.minGalpon || gNum > plant.maxGalpon) continue;

    for (const dc of dayCols) {
      const rawVal = row[dc.colIdx];
      if (rawVal === '' || rawVal === null || rawVal === undefined) continue;
      const numVal = typeof rawVal === 'number'
        ? rawVal
        : Number(String(rawVal).replace(/[^\d.-]/g, ''));
      if (!Number.isFinite(numVal)) continue;

      dc.hasAnyNumeric = true;
      dc.rawRows.push({
        numeroGalpon: gNum,
        codigoGalpon: code || `GALPON${gNum}`,
        nombreGalpon: col0 || `Galpón ${gNum}`,
        totalProduccion: Math.round(numVal)
      });
    }
  }

  const out = [];
  for (const dc of dayCols) {
    if (!dc.hasAnyNumeric) continue;
    const normalized = normalizePlantDayRows(plant, dc.rawRows);
    out.push({ fecha: dc.fecha, ...normalized });
  }
  return out;
}

function parseEgiptoSheetDate(raw) {
  if (!raw) return null;
  const s = String(raw).trim();
  let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) {
    const d = parseInt(m[1], 10);
    const mo = parseInt(m[2], 10);
    const y = parseInt(m[3], 10);
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }
  m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) {
    const y = parseInt(m[1], 10);
    const mo = parseInt(m[2], 10);
    const d = parseInt(m[3], 10);
    if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }
  return null;
}

function isoDateDiffDays(isoA, isoB) {
  const a = new Date(`${isoA}T12:00:00Z`).getTime();
  const b = new Date(`${isoB}T12:00:00Z`).getTime();
  return Math.round((a - b) / 86400000);
}

function parseEgiptoSingleTab(rows) {
  const byDate = new Map();
  if (!Array.isArray(rows) || rows.length < 2) {
    return { byDate, datesAsc: [] };
  }

  const headers = (rows[0] || []).map((h) => String(h || '').trim().toUpperCase());
  const idxDia = headers.indexOf('DIA') >= 0 ? headers.indexOf('DIA') : 2;
  const idxEdad = headers.findIndex((h) => h.includes('EDAD') && h.includes('SEMANA'));
  const semIdx = idxEdad >= 0 ? idxEdad : 3;
  const idxLote = headers.indexOf('LOTE') >= 0 ? headers.indexOf('LOTE') : 5;
  const idxCodLote = headers.indexOf('CODIGO LOTE') >= 0 ? headers.indexOf('CODIGO LOTE') : 6;

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i] || [];
    const fecha = parseEgiptoSheetDate(row[idxDia]);
    if (!fecha) continue;
    const edadRaw = String(row[semIdx] ?? '').trim();
    const lote = String(row[idxCodLote] ?? row[idxLote] ?? '').trim();
    const hasEdad = edadRaw !== '' && !edadRaw.startsWith('#') && edadRaw.toUpperCase() !== 'ND';
    const hasLote = String(row[idxLote] ?? '').trim() !== '' || lote !== '';
    byDate.set(fecha, { fecha, edadRaw, lote, hasEdad, hasLote });
  }

  const datesAsc = Array.from(byDate.keys()).sort();
  return { byDate, datesAsc };
}

function resolveEgiptoAgeForDate(parsedTab, targetFechaIso) {
  if (!parsedTab || parsedTab.datesAsc.length === 0) {
    return { edadSemanas: 'ND', fechaOrigen: '', estado: 'ND', loteCodigo: '' };
  }

  const exact = parsedTab.byDate.get(targetFechaIso);
  if (exact) {
    if (exact.hasEdad) {
      return { edadSemanas: exact.edadRaw, fechaOrigen: targetFechaIso, estado: 'EXACTA', loteCodigo: exact.lote };
    }
    if (!exact.hasLote) {
      return { edadSemanas: 'ND', fechaOrigen: targetFechaIso, estado: 'VACIO', loteCodigo: '' };
    }
  }

  // Buscar fecha <= targetFechaIso más cercana
  let lastBefore = null;
  for (let i = parsedTab.datesAsc.length - 1; i >= 0; i--) {
    const dt = parsedTab.datesAsc[i];
    if (dt <= targetFechaIso) {
      lastBefore = parsedTab.byDate.get(dt);
      break;
    }
  }

  if (lastBefore) {
    if (lastBefore.hasEdad) {
      return { edadSemanas: lastBefore.edadRaw, fechaOrigen: lastBefore.fecha, estado: 'CERCANA', loteCodigo: lastBefore.lote };
    }
    if (!lastBefore.hasLote) {
      return { edadSemanas: 'ND', fechaOrigen: lastBefore.fecha, estado: 'VACIO', loteCodigo: '' };
    }
  }

  // Respaldo: fecha más cercana con edad dentro de un rango razonable (<= 7 días)
  let best = null;
  let bestAbs = Infinity;
  for (const dt of parsedTab.datesAsc) {
    const rec = parsedTab.byDate.get(dt);
    if (!rec?.hasEdad) continue;
    const diff = Math.abs(isoDateDiffDays(dt, targetFechaIso));
    if (diff <= 7 && diff < bestAbs) {
      bestAbs = diff;
      best = rec;
    }
  }
  if (best) {
    return { edadSemanas: best.edadRaw, fechaOrigen: best.fecha, estado: 'CERCANA', loteCodigo: best.lote };
  }

  return { edadSemanas: 'ND', fechaOrigen: '', estado: 'ND', loteCodigo: '' };
}

async function fetchEgiptoAgesWorkbook(forceRefresh = false) {
  if (!forceRefresh && State.egiptoAgesCache) {
    return State.egiptoAgesCache;
  }
  const ranges = [];
  for (let n = 1; n <= 30; n++) {
    ranges.push(`'G${n}'!A1:G1005`);
  }
  const qs = ranges.map((r) => `ranges=${encodeURIComponent(r)}`).join('&');
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(EGIPTO_AGES_SHEET_ID)}/values:batchGet?${qs}&valueRenderOption=FORMATTED_VALUE`;
  const data = await googleApiFetchJson(url);
  const valueRanges = data?.valueRanges || [];

  const byGalpon = new Map();
  for (let n = 1; n <= 30; n++) {
    byGalpon.set(n, parseEgiptoSingleTab(valueRanges[n - 1]?.values || []));
  }
  State.egiptoAgesCache = byGalpon;
  return byGalpon;
}

function buildAgeRowsForDateFromEgipto(byGalpon, fecha) {
  const rows = [];
  for (let n = 1; n <= 20; n++) {
    const res = resolveEgiptoAgeForDate(byGalpon.get(n), fecha);
    rows.push({ planta: 'ALKA1', numeroGalpon: n, ...res });
  }
  for (let n = 21; n <= 30; n++) {
    const res = resolveEgiptoAgeForDate(byGalpon.get(n), fecha);
    rows.push({ planta: 'ALKA2', numeroGalpon: n, ...res });
  }
  for (let n = 1; n <= 8; n++) {
    rows.push({ planta: 'PALMAS', numeroGalpon: n, edadSemanas: 'ND', fechaOrigen: '', estado: 'ND', loteCodigo: '' });
  }
  return rows;
}

function parseCaucaAgesTab(yearStr, mmStr, rows, todayStr) {
  const dayEntries = [];
  if (!Array.isArray(rows) || rows.length < 2) return dayEntries;

  const headers = rows[0] || [];
  const dayCols = [];
  for (let c = 2; c < headers.length; c++) {
    const m = String(headers[c] || '').trim().match(/^(\d{2})\/\d{2}$/);
    if (!m) continue;
    const dayNum = parseInt(m[1], 10);
    if (dayNum < 1 || dayNum > 31) continue;
    const fecha = `${yearStr}-${mmStr}-${String(dayNum).padStart(2, '0')}`;
    if (fecha >= todayStr) continue;
    dayCols.push({ colIdx: c, fecha, mapByPlantGalpon: new Map() });
  }
  if (dayCols.length === 0) return dayEntries;

  let currentPlant = null;
  for (let r = 1; r < rows.length; r++) {
    const row = rows[r] || [];
    const col0 = String(row[0] || '').trim();
    const code = String(row[1] || '').trim().toUpperCase();
    const u0 = col0.toUpperCase();
    if (!col0 && !code) continue;
    if (u0.startsWith('SUBTOTAL') || code.startsWith('TOTAL')) continue;

    if (u0 === 'ALKA 1' || code === '(1–20)' || code === '(1-20)') { currentPlant = 'ALKA1'; continue; }
    if (u0 === 'ALKA 2' || code === '(21–30)' || code === '(21-30)') { currentPlant = 'ALKA2'; continue; }
    if (u0 === 'ALKA PALMAS' || code === '(1–8)' || code === '(1-8)') { currentPlant = 'PALMAS'; continue; }

    const gm = code.match(/^GALPON(\d+)$/) || col0.match(/(\d+)/);
    if (!gm) continue;
    const gNum = parseInt(gm[1], 10);

    let planta = currentPlant;
    if (!planta) {
      if (gNum >= 1 && gNum <= 20) planta = 'ALKA1';
      else if (gNum >= 21 && gNum <= 30) planta = 'ALKA2';
    }
    if (!planta) continue;

    for (const dc of dayCols) {
      const rawCell = String(row[dc.colIdx] ?? '').trim();
      if (!rawCell) continue;
      const isNd = planta === 'PALMAS' || rawCell.toUpperCase() === 'ND' || rawCell === '-';
      dc.mapByPlantGalpon.set(`${planta}|${gNum}`, {
        planta,
        numeroGalpon: gNum,
        edadSemanas: isNd ? 'ND' : rawCell,
        fechaOrigen: isNd ? '' : dc.fecha,
        estado: isNd ? 'ND' : 'EXACTA',
        loteCodigo: ''
      });
    }
  }

  for (const dc of dayCols) {
    if (dc.mapByPlantGalpon.size === 0) continue;
    const egiptoRows = Array.from(dc.mapByPlantGalpon.values());
    // Asegurar PALMAS en ND aunque la hoja no tenga filas llenas
    for (let n = 1; n <= 8; n++) {
      if (!dc.mapByPlantGalpon.has(`PALMAS|${n}`)) {
        egiptoRows.push({ planta: 'PALMAS', numeroGalpon: n, edadSemanas: 'ND', fechaOrigen: '', estado: 'ND', loteCodigo: '' });
      }
    }
    dayEntries.push({
      fecha: dc.fecha,
      rows: egiptoRows,
      fuente: 'CONSOLIDADO_CAUCA'
    });
  }
  return dayEntries;
}

async function fetchAndParseCaucaWorkbook(caucaItem, plantsList, todayStr) {
  let hasAgesSheet = false;
  try {
    const meta = await googleApiFetchJson(
      `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(caucaItem.sheet.id)}?fields=sheets(properties(title))`
    );
    hasAgesSheet = (meta?.sheets || []).some((s) => s?.properties?.title === 'Edad_Semanas');
  } catch { }

  const ranges = plantsList.map((p) => `${p.sheetTabName}!A2:AZ200`);
  const qs = ranges.map((r) => `ranges=${encodeURIComponent(r)}`).join('&');
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(caucaItem.sheet.id)}/values:batchGet?${qs}&valueRenderOption=UNFORMATTED_VALUE`;
  const data = await googleApiFetchJson(url);
  const valueRanges = data?.valueRanges || [];

  const resultByPlant = new Map();
  for (let i = 0; i < plantsList.length; i++) {
    const plant = plantsList[i];
    const rows = valueRanges[i]?.values || [];
    resultByPlant.set(
      plant.id,
      parseCaucaTabDays(plant, caucaItem.year, caucaItem.mm, rows, todayStr)
    );
  }

  let ageEntries = [];
  if (hasAgesSheet) {
    try {
      const ageUrl = `https://sheets.googleapis.com/v4/spreadsheets/${encodeURIComponent(caucaItem.sheet.id)}/values/${encodeURIComponent("'Edad_Semanas'!A2:AZ200")}?valueRenderOption=FORMATTED_VALUE`;
      const ageData = await googleApiFetchJson(ageUrl);
      ageEntries = parseCaucaAgesTab(caucaItem.year, caucaItem.mm, ageData?.values || [], todayStr);
    } catch (errAge) {
      console.warn(`Aviso leyendo Edad_Semanas de ${caucaItem.sheet.name}:`, errAge);
    }
  }

  return { resultByPlant, ageEntries };
}

async function syncCaucaConsolidatedWorkbooks(plantsToSync, rootCsvMapByPlant, todayStr, forceAll, targetDate) {
  let caucaWorkbooks = await listCaucaConsolidatedSheets();
  if (targetDate) {
    const targetMonthKey = targetDate.slice(0, 7);
    caucaWorkbooks = caucaWorkbooks.filter((w) => w.monthKey === targetMonthKey);
  }

  const consolidatedSyncMap = CaucaSQLite.getConsolidatedSyncMap();
  const importedMapByPlant = new Map(
    plantsToSync.map((p) => [p.id, CaucaSQLite.getImportedMapForPlant(p.id)])
  );

  let importedDays = 0;
  let skipped = 0;
  const updatedPlantDateKeys = new Set();

  for (const wb of caucaWorkbooks) {
    const known = consolidatedSyncMap.get(wb.sheet.id);
    const knownMaskSet = new Set(String(known?.plants_mask || '').split(',').filter(Boolean));
    const allCovered = plantsToSync.every((p) => knownMaskSet.has(p.id));

    if (!forceAll && !targetDate && known && known.modified_time === (wb.sheet.modifiedTime || '') && allCovered) {
      skipped++;
      continue;
    }

    const { resultByPlant: parsedByPlant, ageEntries } = await fetchAndParseCaucaWorkbook(wb, plantsToSync, todayStr);
    const wbModMs = parseIsoMs(wb.sheet.modifiedTime);
    const batchItems = [];

    if (ageEntries && ageEntries.length > 0) {
      const filteredAges = targetDate ? ageEntries.filter((a) => a.fecha === targetDate) : ageEntries;
      if (filteredAges.length > 0) {
        await CaucaSQLite.saveDayAgesBatch(filteredAges);
      }
    }

    for (const plant of plantsToSync) {
      const days = parsedByPlant.get(plant.id) || [];
      const importedMap = importedMapByPlant.get(plant.id);
      const plantCsvMap = rootCsvMapByPlant.get(plant.id);

      for (const day of days) {
        if (day.fecha >= todayStr) continue;
        if (targetDate && day.fecha !== targetDate) continue;

        const rootCsv = plantCsvMap?.get(day.fecha);
        if (rootCsv && parseIsoMs(rootCsv.modifiedTime) > wbModMs) {
          // Si el CSV diario en Drive fue actualizado DESPUÉS de este consolidado, prevalece el CSV en Fase 2
          continue;
        }

        const localMeta = importedMap.get(day.fecha);
        if (!forceAll && !targetDate && localMeta) {
          if (localMeta.source_type === 'CONSOLIDADO_CAUCA' && localMeta.modified_time === (wb.sheet.modifiedTime || '')) {
            skipped++;
            continue;
          }
          if (parseIsoMs(localMeta.modified_time) >= wbModMs) {
            skipped++;
            continue;
          }
          const existingRows = CaucaSQLite.getDayData(day.fecha, plant.id);
          if (areDayRowsIdentical(existingRows, day.galpones)) {
            skipped++;
            continue;
          }
        }

        batchItems.push({
          planta: plant.id,
          fecha: day.fecha,
          fileMeta: wb.sheet,
          galponRows: day.galpones,
          totalPlanta: day.totalPlanta,
          cerrada: true,
          sourceType: 'CONSOLIDADO_CAUCA'
        });
        updatedPlantDateKeys.add(`${plant.id}|${day.fecha}`);
        importedDays++;
      }
    }

    const mergedSet = new Set([...knownMaskSet, ...plantsToSync.map((p) => p.id)]);
    const consolidatedMeta = !targetDate ? {
      fileId: wb.sheet.id,
      monthKey: wb.monthKey,
      fileName: wb.sheet.name,
      modifiedTime: wb.sheet.modifiedTime || '',
      plantsMask: Array.from(mergedSet).sort().join(',')
    } : null;

    if (batchItems.length > 0 || consolidatedMeta) {
      await CaucaSQLite.savePlantDaysBatch(batchItems, consolidatedMeta);
    }
  }

  return { importedDays, skipped, updatedPlantDateKeys };
}

async function syncSinglePlant(plant, rootCsvMap, todayStr, forceAll, targetDate, updatedKeysByCauca) {
  const importedMap = CaucaSQLite.getImportedMapForPlant(plant.id);
  const batchItems = [];
  let downloaded = 0;
  let skipped = 0;

  const files = Array.from(rootCsvMap.values());
  for (const file of files) {
    const fecha = extractDateFromFileName(file.name);
    if (!fecha) continue;
    if (targetDate && fecha !== targetDate) continue;

    const isToday = fecha === todayStr;
    const localMeta = importedMap.get(fecha);
    const key = `${plant.id}|${fecha}`;
    const fileModMs = parseIsoMs(file.modifiedTime);

    if (isToday) {
      if (!forceAll && !targetDate && localMeta && localMeta.modified_time === (file.modifiedTime || '')) {
        skipped++;
        continue;
      }
    } else {
      if (updatedKeysByCauca.has(key)) {
        // Ya fue actualizado en Fase 1 desde un consolidado Cauca más reciente o igual al CSV
        skipped++;
        continue;
      }
      if (!forceAll && localMeta) {
        const localModMs = parseIsoMs(localMeta.modified_time);
        const csvIsNewer = fileModMs > 0 && localModMs > 0
          ? fileModMs > localModMs
          : (file.modifiedTime || '') > (localMeta.modified_time || '');

        if (!csvIsNewer && !(targetDate && localMeta.source_type === 'CSV')) {
          skipped++;
          continue;
        }
      }
    }

    const dlUrl = `https://www.googleapis.com/drive/v3/files/${file.id}?alt=media&supportsAllDrives=true`;
    const dlRes = await fetch(dlUrl, {
      headers: { Authorization: `Bearer ${State.accessToken}` }
    });
    if (dlRes.status === 401) throw new Error('AUTH_EXPIRED');
    if (!dlRes.ok) continue;

    const csvText = await dlRes.text();
    const { galpones, totalPlanta } = parseProductionCsv(csvText, plant);

    batchItems.push({
      planta: plant.id,
      fecha,
      fileMeta: file,
      galponRows: galpones,
      totalPlanta,
      cerrada: fecha < todayStr,
      sourceType: 'CSV'
    });
    downloaded++;
  }

  if (batchItems.length > 0) {
    await CaucaSQLite.savePlantDaysBatch(batchItems);
  }
  if (!targetDate) {
    await CaucaSQLite.closePastDatesBefore(todayStr, plant.id);
  }

  return { plant: plant.id, downloaded, skipped, error: null };
}

async function syncCaucaFromDrive(forceAll = false, targetPlant = null, targetDate = null) {
  if (!State.accessToken || Date.now() >= State.tokenExpiry) {
    showLoginModal();
    return;
  }
  if (State.isSyncing) return;

  State.isSyncing = true;
  updateSyncPill('syncing', 'Sincronizando Cauca...');

  try {
    const todayStr = getLocalDateStr();
    const plantsToSync = targetPlant ? PLANTS.filter((p) => p.id === targetPlant) : PLANTS;

    // 1. Listar CSVs en raíz de cada planta (para comparar frescura vs consolidados Cauca)
    const rootCsvMapByPlant = new Map();
    const errors = [];
    for (const plant of plantsToSync) {
      const rMap = new Map();
      const folderId = cleanFolderId(State.folders[plant.id]) || plant.defaultFolderId;
      if (folderId) {
        try {
          const files = await listDriveFilesInFolder(folderId, State.accessToken);
          for (const f of files) {
            const fecha = extractDateFromFileName(f.name);
            if (!fecha) continue;
            const prev = rMap.get(fecha);
            if (!prev || parseIsoMs(f.modifiedTime) > parseIsoMs(prev.modifiedTime)) {
              rMap.set(fecha, f);
            }
          }
        } catch (err) {
          if (err.message === 'AUTH_EXPIRED' || err.message === 'SCOPE_UPGRADE_REQUIRED') throw err;
          console.warn(`Error listando ${plant.name}:`, err);
          errors.push(`${plant.name}: ${err.message}`);
        }
      }
      rootCsvMapByPlant.set(plant.id, rMap);
    }

    // 2. Fase Consolidados Mensuales Seccional Cauca (histórico + días < hoy)
    let consolidatedImported = 0;
    let consolidatedSkipped = 0;
    let updatedKeysByCauca = new Set();

    if (!targetDate || targetDate < todayStr) {
      updateSyncPill('syncing', 'Leyendo consolidados Cauca...');
      try {
        const resCons = await syncCaucaConsolidatedWorkbooks(
          plantsToSync,
          rootCsvMapByPlant,
          todayStr,
          forceAll,
          targetDate
        );
        consolidatedImported = resCons.importedDays;
        consolidatedSkipped = resCons.skipped;
        updatedKeysByCauca = resCons.updatedPlantDateKeys;
      } catch (err) {
        if (err.message === 'AUTH_EXPIRED' || err.message === 'SCOPE_UPGRADE_REQUIRED') throw err;
        console.warn('Error leyendo consolidados Cauca:', err);
        errors.push(`Consolidados Cauca: ${err.message}`);
      }
    }

    // 3. Fase CSVs diarios individuales (hoy + días recientes sin consolidar o modificados después)
    updateSyncPill('syncing', 'Sincronizando CSVs diarios...');
    let totalCsvDownloaded = 0;
    let totalCsvSkipped = 0;

    for (const plant of plantsToSync) {
      try {
        const rootCsvMap = rootCsvMapByPlant.get(plant.id) || new Map();
        const res = await syncSinglePlant(
          plant,
          rootCsvMap,
          todayStr,
          forceAll,
          targetDate,
          updatedKeysByCauca
        );
        totalCsvDownloaded += res.downloaded;
        totalCsvSkipped += res.skipped;
      } catch (err) {
        if (err.message === 'AUTH_EXPIRED' || err.message === 'SCOPE_UPGRADE_REQUIRED') throw err;
        console.warn(`Error en carpeta ${plant.name}:`, err);
        errors.push(`${plant.name}: ${err.message}`);
      }
    }

    // 4. Validar y completar edades en semanas (hoy + fechas importadas sin edad validada)
    try {
      const importedDates = CaucaSQLite.getAllImportedMeta('TODAS').map((m) => m.fecha);
      const selectedMonDate = document.getElementById('selectFechaMonitor')?.value;
      const datesToCheck = Array.from(new Set([
        todayStr,
        ...(selectedMonDate ? [selectedMonDate] : []),
        ...importedDates
      ])).filter(Boolean);
      const targetCheck = targetDate ? [targetDate] : datesToCheck;
      await validateAndSyncAgesForDates(targetCheck, { force: forceAll });
    } catch (errAgeSync) {
      if (errAgeSync.message === 'AUTH_EXPIRED' || errAgeSync.message === 'SCOPE_UPGRADE_REQUIRED') throw errAgeSync;
      console.warn('Aviso validando edades de galpones:', errAgeSync);
      errors.push(`Edades galpones: ${errAgeSync.message}`);
    }

    const totalImported = consolidatedImported + totalCsvDownloaded;
    const totalSkipped = consolidatedSkipped + totalCsvSkipped;

    localStorage.setItem(CONFIG.STORAGE_KEYS.LAST_SYNC, new Date().toISOString());
    updateUserUI();
    renderAllFromSqlite();

    if (errors.length > 0 && totalImported === 0 && totalSkipped === 0) {
      updateSyncPill('error', 'Error Drive');
      showToast(errors[0], 'error');
    } else {
      updateSyncPill('ready', errors.length > 0 ? 'Con alertas' : 'Sincronizado');
      if (totalImported > 0) {
        showToast(
          `Cauca actualizado: ${consolidatedImported} desde Consolidados y ${totalCsvDownloaded} desde CSVs (${totalSkipped} omitido(s)).`,
          'success'
        );
      } else if (errors.length > 0) {
        showToast(`Sincronizado con aviso: ${errors[0]}`, 'error');
      } else {
        showToast(`Cauca al día (${totalSkipped} registro(s)/libro(s) en caché, 0 descargas).`, 'info');
      }
    }
  } catch (err) {
    if (err.message === 'SCOPE_UPGRADE_REQUIRED') {
      localStorage.removeItem(CONFIG.STORAGE_KEYS.SCOPE_VERSION);
      logoutGoogle();
      showToast('Inicia sesión de nuevo para autorizar lectura de Google Sheets (una sola vez).', 'info');
    } else if (err.message === 'AUTH_EXPIRED') {
      logoutGoogle();
      showToast('Sesión expirada. Inicia sesión nuevamente.', 'error');
    } else {
      updateSyncPill('error', 'Error Drive');
      showToast('Error Drive: ' + err.message, 'error');
    }
  } finally {
    State.egiptoAgesCache = null;
    State.isSyncing = false;
  }
}

function shouldRefreshDayAges(fecha, todayStr, force = false) {
  if (!fecha) return false;
  const val = CaucaSQLite.getDayAgeValidation(fecha);
  if (!val || Number(val.validado || 0) !== 1) return true;
  if (fecha === todayStr && Number(val.total_exactas || 0) === 0) {
    if (force) return true;
    const lastMs = parseIsoMs(val.actualizado_en);
    if (!lastMs || (Date.now() - lastMs) > 10 * 60 * 1000) {
      return true;
    }
  }
  return force && fecha === todayStr;
}

async function validateAndSyncAgesForDates(candidateDates, { force = false } = {}) {
  if (!State.accessToken || Date.now() >= State.tokenExpiry) return { updated: 0, skipped: 0 };
  const todayStr = getLocalDateStr();
  const uniqueDates = Array.from(new Set((candidateDates || []).filter(Boolean)));
  const pendingDates = uniqueDates.filter((f) => shouldRefreshDayAges(f, todayStr, force));
  if (pendingDates.length === 0) {
    return { updated: 0, skipped: uniqueDates.length };
  }

  updateSyncPill('syncing', 'Validando edad de galpones...');
  const byGalpon = await fetchEgiptoAgesWorkbook(force);
  const batch = pendingDates.map((fecha) => ({
    fecha,
    rows: buildAgeRowsForDateFromEgipto(byGalpon, fecha),
    fuente: 'SHEET_EGIPTO',
    validado: true
  }));

  await CaucaSQLite.saveDayAgesBatch(batch);
  return { updated: batch.length, skipped: uniqueDates.length - batch.length };
}

async function validateSelectedMonitorDateAges(force = false) {
  if (State.isValidatingAges) return;
  const fecha = document.getElementById('selectFechaMonitor')?.value || getLocalDateStr();
  if (!State.accessToken || Date.now() >= State.tokenExpiry) {
    if (force) showLoginModal();
    return;
  }

  State.isValidatingAges = true;
  const btn = document.getElementById('btnValidarEdades');
  if (btn) btn.disabled = true;
  try {
    const res = await validateAndSyncAgesForDates([fecha], { force });
    renderAllFromSqlite();
    const val = CaucaSQLite.getDayAgeValidation(fecha);
    if (force) {
      if (res.updated > 0) {
        showToast(
          `Edades validadas para ${fecha}: ${val?.total_exactas || 0} exactas, ${val?.total_cercanas || 0} cercanas, ${val?.total_nd || 0} ND (+ Hotraco Palmas ND).`,
          'success'
        );
      } else {
        showToast(`El día ${fecha} ya tenía edades validadas.`, 'info');
      }
    }
  } catch (err) {
    if (err.message === 'SCOPE_UPGRADE_REQUIRED') {
      localStorage.removeItem(CONFIG.STORAGE_KEYS.SCOPE_VERSION);
      logoutGoogle();
      showToast('Inicia sesión de nuevo para autorizar lectura de Google Sheets.', 'info');
    } else if (err.message === 'AUTH_EXPIRED') {
      logoutGoogle();
      showToast('Sesión expirada. Inicia sesión nuevamente.', 'error');
    } else if (force) {
      showToast(`Error validando edades: ${err.message}`, 'error');
    }
  } finally {
    State.isValidatingAges = false;
    if (btn) btn.disabled = false;
    if (!State.isSyncing) updateSyncPill('ready', 'Listo');
  }
}

function updateSyncPill(mode, text) {
  const pill = document.getElementById('syncStatusPill');
  const lbl = document.getElementById('syncStatusText');
  if (!pill || !lbl) return;
  pill.classList.remove('syncing', 'error');
  if (mode === 'syncing') pill.classList.add('syncing');
  if (mode === 'error') pill.classList.add('error');
  lbl.textContent = text;
}

// =============================================================================
// RESOLUCIÓN POR GALPÓN (SOLO DÍA ACTUAL: AUTO / MQTT / ARCHIVOS) Y EFECTOS VISUALES
// =============================================================================
const MONITOR_LAST_SHOWN = {
  kpiScope: null,
  kpiDate: null,
  kpiTotalHoy: null,
  alka1: null,
  alka2: null,
  palmas: null
};
const FLASH_TIMERS = new WeakMap();

/**
 * Dispara animación visual temporal sobre un elemento (Header Totalizador o Card de Planta).
 */
function triggerChangeFlash(el) {
  if (!el) return;
  const prevTimer = FLASH_TIMERS.get(el);
  if (prevTimer) clearTimeout(prevTimer);

  el.classList.remove('val-changed');
  void el.offsetWidth;
  el.classList.add('val-changed');

  const tid = setTimeout(() => {
    el.classList.remove('val-changed');
    FLASH_TIMERS.delete(el);
  }, 1900);
  FLASH_TIMERS.set(el, tid);
}

function selectGalponReadingToday(sqliteRow, sqliteTime, mqttSlot, galponNum, mode) {
  const driveVal = sqliteRow ? Number(sqliteRow.total_produccion || 0) : null;
  const hasMqtt = !!mqttSlot;
  const mqttVal = hasMqtt ? Number(mqttSlot.valuesByNum[galponNum] || 0) : null;
  const mqttTime = hasMqtt ? (mqttSlot.updatedAtByNum?.[galponNum] || mqttSlot.receivedAt) : null;
  const prevMqttVal = hasMqtt ? Number(mqttSlot.prevValuesByNum?.[galponNum] || 0) : 0;

  if (mode === 'mqtt') {
    const mqttOnlyDiff = (hasMqtt && prevMqttVal > 0 && mqttVal > prevMqttVal) ? (mqttVal - prevMqttVal) : 0;
    return { val: mqttVal ?? 0, source: hasMqtt ? 'MQTT' : 'NONE', updatedAt: mqttTime, diffVsDrive: mqttOnlyDiff };
  }
  if (mode === 'drive') {
    return { val: driveVal ?? 0, source: sqliteRow ? 'DRIVE' : 'NONE', updatedAt: sqliteTime, diffVsDrive: 0 };
  }

  // Modo AUTO: decide por cada galpón hoy
  if (!hasMqtt && !sqliteRow) return { val: 0, source: 'NONE', updatedAt: null, diffVsDrive: 0 };
  if (hasMqtt && !sqliteRow) {
    const firstOrNextDiff = (prevMqttVal > 0 && mqttVal > prevMqttVal) ? (mqttVal - prevMqttVal) : 0;
    return { val: mqttVal, source: 'MQTT', updatedAt: mqttTime, diffVsDrive: firstOrNextDiff };
  }
  if (!hasMqtt && sqliteRow) return { val: driveVal, source: 'DRIVE', updatedAt: sqliteTime, diffVsDrive: 0 };

  if (mqttVal === 0 && driveVal > 0) {
    return { val: driveVal, source: 'DRIVE', updatedAt: sqliteTime, diffVsDrive: 0 };
  }

  const isLiveNewer = !mqttSlot.isRetained && mqttTime && sqliteTime && mqttTime >= sqliteTime;
  if (isLiveNewer || mqttVal >= driveVal) {
    const prevRef = prevMqttVal > 0 ? prevMqttVal : (driveVal > 0 ? driveVal : 0);
    return {
      val: mqttVal,
      source: 'MQTT',
      updatedAt: mqttTime,
      diffVsDrive: (prevRef > 0 && mqttVal > prevRef) ? (mqttVal - prevRef) : 0
    };
  }

  return { val: driveVal, source: 'DRIVE', updatedAt: sqliteTime, diffVsDrive: 0 };
}

function getSourceBadgeMeta(source) {
  if (source === 'MQTT') return { cls: 'src-mqtt', text: 'LIVE' };
  if (source === 'DRIVE') return { cls: 'src-drive', text: 'Archivo' };
  if (source === 'MIX') return { cls: 'src-mix', text: 'LIVE+Arch' };
  return { cls: 'src-none', text: 'Sin dato' };
}

function getEffectivePlantDay(plantaId, fecha, preloadedSqliteRows = null, importedMapCache = null) {
  const todayStr = getLocalDateStr();
  const plant = getPlantConfig(plantaId);
  const sqliteRows = preloadedSqliteRows || CaucaSQLite.getDayData(fecha, plantaId);
  const importedMap = importedMapCache || CaucaSQLite.getImportedMapForPlant(plantaId);
  const meta = importedMap.get(fecha);
  const sqliteTime = meta?.modified_time || null;

  // Fechas pasadas o modo Archivos/SQLite salen exclusivamente de SQLite
  if (fecha !== todayStr || State.hoySource === 'drive') {
    const totalP = sqliteRows.reduce((s, r) => s + Number(r.total_produccion || 0), 0);
    const activosP = sqliteRows.filter((r) => Number(r.total_produccion || 0) > 0).length;
    const hasData = sqliteRows.length > 0;
    return {
      planta: plantaId,
      fecha,
      rows: sqliteRows.map((r) => ({ ...r, source: 'DRIVE', updatedAt: sqliteTime, diffVsDrive: 0 })),
      total: totalP,
      activos: activosP,
      diffVsDrive: 0,
      source: hasData ? 'DRIVE' : 'NONE',
      latestMod: sqliteTime
    };
  }

  const sqliteByNum = new Map(sqliteRows.map((r) => [Number(r.numero_galpon), r]));
  const topicDefs = MQTT_TOPIC_DEFS.filter((d) => d.plantId === plantaId);
  const rows = [];
  let total = 0;
  let activos = 0;
  let diffTotal = 0;
  let mqttCount = 0;
  let driveCount = 0;
  let latestMod = null;

  for (const def of topicDefs) {
    const slot = State.mqttDataByKey.get(def.key);
    const mqttSlot = slot && slot.fecha === todayStr ? slot : null;

    for (let n = def.minGalpon; n <= def.maxGalpon; n++) {
      const sRow = sqliteByNum.get(n);
      const picked = selectGalponReadingToday(sRow, sqliteTime, mqttSlot, n, State.hoySource);
      if (picked.source === 'MQTT') mqttCount++;
      else if (picked.source === 'DRIVE') driveCount++;

      if (picked.updatedAt) {
        latestMod = pickLatestIso(latestMod, picked.updatedAt);
      }

      total += picked.val;
      if (picked.val > 0) activos++;
      if (picked.source === 'MQTT' && picked.diffVsDrive > 0) diffTotal += picked.diffVsDrive;

      rows.push({
        planta: plantaId,
        fecha,
        numero_galpon: n,
        codigo_galpon: sRow?.codigo_galpon || `GALPON${n}`,
        nombre_galpon: sRow?.nombre_galpon || `Galpón ${n}`,
        total_produccion: picked.val,
        source: picked.source,
        updatedAt: picked.updatedAt,
        diffVsDrive: picked.diffVsDrive
      });
    }
  }

  let source = 'NONE';
  if (mqttCount > 0 && driveCount > 0) source = 'MIX';
  else if (mqttCount > 0) source = 'MQTT';
  else if (driveCount > 0) source = 'DRIVE';

  rows.sort((a, b) => a.numero_galpon - b.numero_galpon);
  return { planta: plantaId, fecha, rows, total, activos, diffVsDrive: diffTotal, source, latestMod };
}

function getEffectiveTodayRows(plantaFilter = 'TODAS', numeroGalpon = 0) {
  const todayStr = getLocalDateStr();
  const targetPlants = plantaFilter === 'TODAS' ? PLANTS : PLANTS.filter((p) => p.id === plantaFilter);
  const out = [];
  for (const p of targetPlants) {
    const eff = getEffectivePlantDay(p.id, todayStr);
    for (const r of eff.rows) {
      if (r.source === 'NONE') continue;
      if (numeroGalpon > 0 && Number(r.numero_galpon) !== numeroGalpon) continue;
      out.push(r);
    }
  }
  return out;
}

function getEffectiveProductionRows(planta = 'TODAS', ini = null, fin = null, galpon = 0) {
  const baseRows = CaucaSQLite.queryProduction(planta, ini || null, fin || null, galpon);
  if (State.hoySource === 'drive') return baseRows;

  const todayStr = getLocalDateStr();
  const inRange = (!ini || todayStr >= ini) && (!fin || todayStr <= fin);
  if (!inRange) return baseRows;

  const withoutToday = baseRows.filter((r) => r.fecha !== todayStr);
  const effectiveToday = getEffectiveTodayRows(planta, galpon);
  return [...effectiveToday, ...withoutToday].sort(
    (a, b) => b.fecha.localeCompare(a.fecha) || a.planta.localeCompare(b.planta) || a.numero_galpon - b.numero_galpon
  );
}

function pickLatestIso(curIso, candIso) {
  if (!candIso) return curIso;
  const candMs = new Date(candIso).getTime();
  if (!Number.isFinite(candMs) || candMs <= 0) return curIso;
  if (!curIso) return candIso;
  const curMs = new Date(curIso).getTime();
  return !Number.isFinite(curMs) || candMs > curMs ? candIso : curIso;
}

function getMostRecentCardTimestampIso(eff) {
  let latestIso = null;
  for (const r of (eff?.rows || [])) {
    if (r?.updatedAt) {
      latestIso = pickLatestIso(latestIso, r.updatedAt);
    }
  }
  return latestIso || eff?.latestMod || null;
}

/**
 * Calcula el estado del LED evaluando directamente una hora de actualización (card galpón, sección PX o planta):
 * - Verde (< 5 min)
 * - Amarillo (>= 5 min y < 10 min)
 * - Rojo (>= 10 min o sin actualización tras conectar)
 * - Verde-amarillo parpadeante (solo mientras conecta sin datos previos)
 */
function getTimestampFreshnessMeta(tsIso, nowMs = Date.now(), allowConnectingPending = true) {
  const tsMs = tsIso ? new Date(tsIso).getTime() : NaN;
  if (!Number.isFinite(tsMs) || tsMs <= 0) {
    if (allowConnectingPending && State.mqttState === 'connecting') {
      return {
        cls: 'led-pending',
        status: 'pending',
        tsIso: '',
        diffMin: null,
        title: 'Conectando / esperando datos...'
      };
    }
    return {
      cls: 'led-red',
      status: 'red',
      tsIso: '',
      diffMin: null,
      title: 'Sin actualización registrada hoy'
    };
  }

  const diffMin = Math.max(0, (nowMs - tsMs) / 60000);
  const minsInt = Math.floor(diffMin);
  const timeStr = new Date(tsMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  if (diffMin >= 10) {
    return {
      cls: 'led-red',
      status: 'red',
      tsIso,
      diffMin,
      title: `Última act.: ${timeStr} (hace ${minsInt} min · >=10 min)`
    };
  }
  if (diffMin >= 5) {
    return {
      cls: 'led-yellow',
      status: 'yellow',
      tsIso,
      diffMin,
      title: `Última act.: ${timeStr} (hace ${minsInt} min · 5-10 min)`
    };
  }
  return {
    cls: 'led-green',
    status: 'green',
    tsIso,
    diffMin,
    title: `Última act.: ${timeStr} (hace ${minsInt} min · al día)`
  };
}

function getPlantFreshnessMeta(plantId, eff, nowMs = Date.now()) {
  const latestCardIso = getMostRecentCardTimestampIso(eff);
  return getTimestampFreshnessMeta(latestCardIso, nowMs, true);
}

function applyLedElementState(el, freshness) {
  if (!el) return;
  el.classList.remove('led-green', 'led-yellow', 'led-red', 'led-pending');
  el.classList.add(freshness.cls);
  el.title = freshness.title;
  if (freshness.tsIso !== undefined && el.dataset && el.dataset.ledTs !== undefined) {
    el.dataset.ledTs = freshness.tsIso || '';
  }
}

function updateAllPlantFreshnessLeds() {
  const todayStr = getLocalDateStr();
  const nowMs = Date.now();
  const effAlka1 = getEffectivePlantDay('ALKA1', todayStr);
  const effAlka2 = getEffectivePlantDay('ALKA2', todayStr);
  const effPalmas = getEffectivePlantDay('PALMAS', todayStr);
  const byPlant = {
    ALKA1: { eff: effAlka1, pillId: 'ledPillAlka1' },
    ALKA2: { eff: effAlka2, pillId: 'ledPillAlka2' },
    PALMAS: { eff: effPalmas, pillId: 'ledPillPalmas' }
  };

  for (const [plantId, info] of Object.entries(byPlant)) {
    const freshness = getPlantFreshnessMeta(plantId, info.eff, nowMs);
    applyLedElementState(document.getElementById(info.pillId), freshness);
    document.querySelectorAll(`[data-plant-led="${plantId}"]`).forEach((el) => {
      applyLedElementState(el, freshness);
    });
  }

  document.querySelectorAll('[data-led-ts]').forEach((el) => {
    const tsIso = el.dataset.ledTs || null;
    applyLedElementState(el, getTimestampFreshnessMeta(tsIso, nowMs, true));
  });
}

function applyKpiSrcTag(tagEl, source) {
  if (!tagEl) return;
  if (source && source !== 'NONE') {
    tagEl.textContent = getSourceBadgeMeta(source).text;
    tagEl.classList.remove('hidden');
  } else {
    tagEl.classList.add('hidden');
  }
}

function updatePlantKpiCard(plantCfg, eff, sameDate, prevTotal, isActive) {
  const idMap = {
    ALKA1: { card: 'kpiCardAlka1', val: 'kpiTotalAlka1', tag: 'kpiAlka1SrcTag', sub: 'kpiAlka1Sub' },
    ALKA2: { card: 'kpiCardAlka2', val: 'kpiTotalAlka2', tag: 'kpiAlka2SrcTag', sub: 'kpiAlka2Sub' },
    PALMAS: { card: 'kpiCardPalmas', val: 'kpiTotalPalmas', tag: 'kpiPalmasSrcTag', sub: 'kpiPalmasSub' }
  };
  const ids = idMap[plantCfg.id];
  if (!ids) return;

  const cardEl = document.getElementById(ids.card);
  const valEl = document.getElementById(ids.val);
  const tagEl = document.getElementById(ids.tag);
  const subEl = document.getElementById(ids.sub);

  if (cardEl) cardEl.classList.toggle('kpi-active', isActive);
  if (valEl) {
    const diffHtml = eff.diffVsDrive > 0
      ? ` <small class="kpi-diff-badge">+${eff.diffVsDrive.toLocaleString()}</small>`
      : '';
    valEl.innerHTML = `${eff.total.toLocaleString()} <span>Und</span>${diffHtml}`;
  }
  applyKpiSrcTag(tagEl, eff.source);

  if (subEl) {
    const cap = plantCfg.maxGalpon - plantCfg.minGalpon + 1;
    const timeStr = eff.latestMod
      ? new Date(eff.latestMod).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : '';
    const timePart = timeStr ? ` · ${timeStr}` : '';
    subEl.textContent = `${plantCfg.rangeLabel} · ${eff.activos}/${cap} activos${timePart}`;
  }

  if (sameDate && prevTotal !== eff.total) {
    triggerChangeFlash(cardEl);
    triggerChangeFlash(valEl);
  }
}

function updateKpiHeaderToday(todayStr, scope, hoyDisplay, diffHoyDisplay, hoySourceTag, activosDisplay, capacidadGalpones, effByPlant) {
  const cardEl = document.getElementById('kpiCardHoy');
  const totalEl = document.getElementById('kpiTotalHoy');
  const srcTagEl = document.getElementById('kpiHoySrcTag');
  const subEl = document.getElementById('kpiHoySub');

  if (cardEl) cardEl.classList.toggle('kpi-active', scope === 'TODAS');
  const diffHtml = diffHoyDisplay > 0
    ? ` <small class="kpi-diff-badge">+${diffHoyDisplay.toLocaleString()}</small>`
    : '';
  totalEl.innerHTML = `${hoyDisplay.toLocaleString()} <span>Und</span>${diffHtml}`;
  applyKpiSrcTag(srcTagEl, hoySourceTag);

  if (subEl) {
    const scopeLabel = scope === 'TODAS' ? '3 plantas Cauca' : getPlantConfig(scope).name;
    subEl.textContent = `${activosDisplay} / ${capacidadGalpones} galpones activos · ${scopeLabel}`;
  }

  const sameDate = MONITOR_LAST_SHOWN.kpiDate === todayStr;
  const tAlka1 = effByPlant.ALKA1.total;
  const tAlka2 = effByPlant.ALKA2.total;
  const tPalmas = effByPlant.PALMAS.total;

  if (sameDate && MONITOR_LAST_SHOWN.kpiScope === scope && MONITOR_LAST_SHOWN.kpiTotalHoy !== hoyDisplay) {
    triggerChangeFlash(cardEl);
    triggerChangeFlash(totalEl);
  }

  updatePlantKpiCard(PLANTS[0], effByPlant.ALKA1, sameDate, MONITOR_LAST_SHOWN.alka1, scope === 'ALKA1');
  updatePlantKpiCard(PLANTS[1], effByPlant.ALKA2, sameDate, MONITOR_LAST_SHOWN.alka2, scope === 'ALKA2');
  updatePlantKpiCard(PLANTS[2], effByPlant.PALMAS, sameDate, MONITOR_LAST_SHOWN.palmas, scope === 'PALMAS');

  MONITOR_LAST_SHOWN.kpiScope = scope;
  MONITOR_LAST_SHOWN.kpiDate = todayStr;
  MONITOR_LAST_SHOWN.kpiTotalHoy = hoyDisplay;
  MONITOR_LAST_SHOWN.alka1 = tAlka1;
  MONITOR_LAST_SHOWN.alka2 = tAlka2;
  MONITOR_LAST_SHOWN.palmas = tPalmas;
}

// =============================================================================
// RENDERIZADO DESDE SQLITE + MQTT (HOY)
// =============================================================================
function renderAllFromSqlite() {
  const todayStr = getLocalDateStr();
  const stats = CaucaSQLite.getSummaryStats(todayStr);
  const sizeKb = CaucaSQLite.getDatabaseSizeKb();

  const ini = document.getElementById('filtroFechaInicio').value;
  const fin = document.getElementById('filtroFechaFin').value;
  const galpon = parseInt(document.getElementById('filtroGalpon').value || '0', 10);

  State.filteredRows = getEffectiveProductionRows(State.selectedPlant, ini || null, fin || null, galpon);

  // Totales efectivos de hoy por planta (SQLite + MQTT según modo)
  const effAlka1 = getEffectivePlantDay('ALKA1', todayStr);
  const effAlka2 = getEffectivePlantDay('ALKA2', todayStr);
  const effPalmas = getEffectivePlantDay('PALMAS', todayStr);
  const effByPlant = { ALKA1: effAlka1, ALKA2: effAlka2, PALMAS: effPalmas };

  const tAlka1 = effAlka1.total;
  const tAlka2 = effAlka2.total;
  const tPalmas = effPalmas.total;
  const totalHoyCauca = tAlka1 + tAlka2 + tPalmas;

  let hoyDisplay = totalHoyCauca;
  let diffHoyDisplay = effAlka1.diffVsDrive + effAlka2.diffVsDrive + effPalmas.diffVsDrive;
  let activosDisplay = effAlka1.activos + effAlka2.activos + effPalmas.activos;
  let capacidadGalpones = 38;
  let hoySourceTag = 'NONE';

  const visibleSources = (State.selectedPlant === 'TODAS' ? PLANTS : PLANTS.filter((p) => p.id === State.selectedPlant))
    .map((p) => effByPlant[p.id].source)
    .filter((s) => s !== 'NONE');
  if (visibleSources.includes('MIX') || (visibleSources.includes('MQTT') && visibleSources.includes('DRIVE'))) {
    hoySourceTag = 'MIX';
  } else if (visibleSources.includes('MQTT')) {
    hoySourceTag = 'MQTT';
  } else if (visibleSources.includes('DRIVE')) {
    hoySourceTag = 'DRIVE';
  }

  if (State.selectedPlant !== 'TODAS') {
    const pCfg = getPlantConfig(State.selectedPlant);
    const pEff = effByPlant[State.selectedPlant];
    hoyDisplay = pEff.total;
    diffHoyDisplay = pEff.diffVsDrive;
    activosDisplay = pEff.activos;
    capacidadGalpones = pCfg.maxGalpon - pCfg.minGalpon + 1;
    document.getElementById('kpiHoyTitle').textContent = `TOTAL ${pCfg.name} HOY`;
  } else {
    document.getElementById('kpiHoyTitle').textContent = 'TOTAL CAUCA HOY';
  }

  updateKpiHeaderToday(todayStr, State.selectedPlant, hoyDisplay, diffHoyDisplay, hoySourceTag, activosDisplay, capacidadGalpones, effByPlant);

  document.getElementById('lblSqliteBadge').textContent = `SQLite: ${stats.diasUnicos} días`;

  const deltaHoyVsSqlite = totalHoyCauca - stats.totalHoyCauca;
  document.getElementById('totalUltimos7Dias').textContent = (stats.total7DiasCauca + deltaHoyVsSqlite).toLocaleString();
  document.getElementById('totalMesActual').textContent = (stats.totalMesCauca + deltaHoyVsSqlite).toLocaleString();

  populateMonitorDateSelector(todayStr);
  renderMonitorView();
  updateAllPlantFreshnessLeds();
  renderConsolidado();
  renderDetallePorGalpon();
  renderSqliteControlTab(sizeKb, stats);
}

function populateMonitorDateSelector(todayStr) {
  const select = document.getElementById('selectFechaMonitor');
  const prev = select.value;
  const metas = CaucaSQLite.getAllImportedMeta();
  const uniqueDates = Array.from(new Set(metas.map((m) => m.fecha))).sort((a, b) => b.localeCompare(a));
  if (!uniqueDates.includes(todayStr)) uniqueDates.unshift(todayStr);

  select.innerHTML = uniqueDates
    .map((f) => `<option value="${f}">${f === todayStr ? `${f} (Hoy)` : f}</option>`)
    .join('');

  select.value = uniqueDates.includes(prev) ? prev : uniqueDates[0];
}

function buildGalponAgeBadgeHtml(plantId, n, fecha, agesMap) {
  if (plantId === 'PALMAS') {
    return `<span class="galpon-age is-nd" title="HOTRACO PALMAS: sin datos de edad en semanas (ND)">ND</span>`;
  }
  const ageInfo = agesMap?.get(`${plantId}|${n}`) || null;
  const rawAge = String(ageInfo?.edad_semanas || '').trim();
  const estado = String(ageInfo?.edad_estado || '').trim();

  if (!ageInfo || !rawAge || rawAge.toUpperCase() === 'ND' || estado === 'VACIO' || estado === 'ND') {
    const extra = ageInfo?.edad_fecha_origen
      ? `Sin datos de edad al ${fecha} (último chequeo ${ageInfo.edad_fecha_origen})`
      : `Sin datos de edad para ${fecha} (ND)`;
    return `<span class="galpon-age is-nd" title="${escapeHtml(extra)}">ND</span>`;
  }

  const loteHint = ageInfo.lote_codigo ? ` · Lote ${ageInfo.lote_codigo}` : '';
  if (estado === 'CERCANA' && ageInfo.edad_fecha_origen && ageInfo.edad_fecha_origen !== fecha) {
    const p = ageInfo.edad_fecha_origen.split('-');
    const shortDt = p.length === 3 ? `${p[2]}/${p[1]}` : ageInfo.edad_fecha_origen;
    return `<span class="galpon-age is-near" title="Edad semanas (fecha más cercana: ${escapeHtml(ageInfo.edad_fecha_origen)}${escapeHtml(loteHint)})">Sem ${escapeHtml(rawAge)}·${escapeHtml(shortDt)}</span>`;
  }

  return `<span class="galpon-age is-exact" title="Edad semanas al ${escapeHtml(fecha)}${escapeHtml(loteHint)}">Sem ${escapeHtml(rawAge)}</span>`;
}

function buildPlantSectionRender(plant, section, byNum, recentCutoff, isToday = true, fecha = '', agesMap = null) {
  const cards = [];
  let sectionTotal = 0;
  let sectionDiff = 0;
  let mqttCount = 0;
  let driveCount = 0;
  let latestUpdatedAt = null;
  const nowMs = Date.now();

  for (let n = section.minGalpon; n <= section.maxGalpon; n++) {
    const r = byNum.get(n);
    const val = Number(r?.total_produccion || 0);
    sectionTotal += val;

    const gSrc = r?.source || 'NONE';
    if (gSrc === 'MQTT') {
      mqttCount++;
      if (r?.diffVsDrive > 0) sectionDiff += r.diffVsDrive;
    } else if (gSrc === 'DRIVE') {
      driveCount++;
    }

    if (r?.updatedAt) {
      latestUpdatedAt = pickLatestIso(latestUpdatedAt, r.updatedAt);
    }

    const recentTs = State.recentMqttChanges.get(`${plant.id}|${n}`) || 0;
    const isFlash = gSrc === 'MQTT' && recentTs > recentCutoff;
    const tsMs = r?.updatedAt ? new Date(r.updatedAt).getTime() : NaN;
    const timeStr = Number.isFinite(tsMs) && tsMs > 0
      ? new Date(tsMs).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      : '';
    const gFreshness = isToday ? getTimestampFreshnessMeta(r?.updatedAt || null, nowMs, true) : null;
    const miniLedHtml = gFreshness
      ? `<span class="plant-led mini-led ${gFreshness.cls}" data-led-ts="${escapeHtml(gFreshness.tsIso || '')}" title="${escapeHtml(gFreshness.title)}"></span>`
      : '';

    const ageBadgeHtml = buildGalponAgeBadgeHtml(plant.id, n, fecha, agesMap);
    const hasDiff = gSrc === 'MQTT' && r?.diffVsDrive > 0;
    const badgeHtml = hasDiff
      ? `<span class="galpon-code tag-mqtt">+${r.diffVsDrive.toLocaleString()}</span>`
      : '';

    let srcLabel = 'Sin dato';
    let metaCls = 'is-none-txt';
    if (gSrc === 'MQTT') {
      srcLabel = 'LIVE';
      metaCls = 'is-mqtt-txt';
    } else if (gSrc === 'DRIVE') {
      srcLabel = 'Archivo';
      metaCls = 'is-drive-txt';
    }

    const metaHtml = `
      <div class="galpon-meta ${metaCls}">
        ${timeStr ? `<span class="galpon-meta-time">${escapeHtml(timeStr)}</span>` : ''}
        <span class="galpon-meta-src">${escapeHtml(srcLabel)}</span>
      </div>
    `;

    cards.push(`
      <div class="galpon-card p-${plant.id} ${val === 0 ? 'sin-dato' : ''} ${gSrc === 'MQTT' ? 'is-mqtt' : ''} ${isFlash ? 'mqtt-flash' : ''}">
        <div class="galpon-card-top">
          <span class="galpon-name-wrap">
            ${miniLedHtml}
            <span class="galpon-name">${escapeHtml(r?.nombre_galpon || `Galpón ${n}`)}</span>
          </span>
          <div class="galpon-top-right">
            ${ageBadgeHtml}
          </div>
        </div>
        <div class="galpon-main-row">
          <div class="galpon-value-wrap">
            <span class="galpon-value">${val.toLocaleString()}</span>
            ${badgeHtml}
          </div>
          ${metaHtml}
        </div>
      </div>
    `);
  }

  let sectionSource = 'NONE';
  if (mqttCount > 0 && driveCount > 0) sectionSource = 'MIX';
  else if (mqttCount > 0) sectionSource = 'MQTT';
  else if (driveCount > 0) sectionSource = 'DRIVE';

  return { cardsHtml: cards.join(''), total: sectionTotal, diff: sectionDiff, source: sectionSource, latestUpdatedAt };
}

function updateMonitorAgeValidationBanner(fecha, ageVal) {
  const pill = document.getElementById('lblMonitorEdadValidacion');
  if (!pill) return;
  pill.classList.remove('is-ok', 'is-warn', 'is-pending');

  if (!ageVal || Number(ageVal.validado || 0) !== 1) {
    pill.classList.add('is-pending');
    pill.textContent = `Edades: Sin validar (${fecha})`;
    pill.title = 'Aún no se ha validado la edad de galpones para esta fecha.';
    return;
  }

  const ex = Number(ageVal.total_exactas || 0);
  const ce = Number(ageVal.total_cercanas || 0);
  const nd = Number(ageVal.total_nd || 0);

  if (ex > 0) {
    pill.classList.add('is-ok');
    pill.textContent = `✓ Edades ${fecha}: ${ex} exactas${ce > 0 ? ` · ${ce} cerc.` : ''} · ${nd} ND`;
    pill.title = `Validado (${ageVal.fuente || 'SQLite'}). HOTRACO PALMAS muestra ND.`;
  } else if (ce > 0) {
    pill.classList.add('is-warn');
    pill.textContent = `✓ Edades (cercana): ${ce} galp. · ${nd} ND`;
    pill.title = `Fecha exacta ${fecha} aún no estaba en Registro Avícola; usando fecha más cercana (${ageVal.fuente || 'SQLite'}). HOTRACO PALMAS en ND.`;
  } else {
    pill.classList.add('is-warn');
    pill.textContent = `✓ Día validado: ${nd} ND`;
    pill.title = `Validado (${ageVal.fuente || 'SQLite'}). Sin edades activas para ${fecha}.`;
  }
}

function renderMonitorView() {
  const todayStr = getLocalDateStr();
  const fecha = document.getElementById('selectFechaMonitor').value || todayStr;
  const isToday = fecha === todayStr;
  const modeLabel = isToday ? (State.hoySource === 'mqtt' ? 'Solo LIVE' : State.hoySource === 'drive' ? 'Solo SQLite/Drive' : 'Auto LIVE+SQLite') : 'Histórico SQLite';
  document.getElementById('lblMonitorFecha').textContent = `Mostrando fecha: ${fecha} · ${modeLabel}`;

  const agesMap = CaucaSQLite.getDayAgesMap(fecha);
  const ageVal = CaucaSQLite.getDayAgeValidation(fecha);
  updateMonitorAgeValidationBanner(fecha, ageVal);

  const allDayRows = CaucaSQLite.getDayData(fecha, 'TODAS');
  const rawByPlant = { ALKA1: [], ALKA2: [], PALMAS: [] };
  for (const r of allDayRows) {
    if (rawByPlant[r.planta]) rawByPlant[r.planta].push(r);
  }

  const effByPlant = {};
  for (const p of PLANTS) {
    effByPlant[p.id] = getEffectivePlantDay(p.id, fecha, rawByPlant[p.id]);
  }

  // Secciones de galpones según planta seleccionada (dividiendo PX1 y PX2 en ALKA 1)
  const visiblePlants = State.selectedPlant === 'TODAS' ? PLANTS : PLANTS.filter((p) => p.id === State.selectedPlant);
  const recentCutoff = Date.now() - 5500;
  let totalVisible = 0;

  const sectionsHtml = visiblePlants.map((p) => {
    const eff = effByPlant[p.id];
    const totalP = eff.total;
    totalVisible += totalP;
    const badge = getSourceBadgeMeta(eff.source);
    const secFreshness = isToday ? getPlantFreshnessMeta(p.id, eff) : null;
    const secLedHtml = secFreshness
      ? `<span class="plant-led ${secFreshness.cls}" data-plant-led="${p.id}" title="${escapeHtml(secFreshness.title)}"></span>`
      : '';
    const byNum = new Map((eff.rows || []).map((r) => [Number(r.numero_galpon), r]));
    const sections = p.sections || [{ key: p.id, title: p.subtitle, rangeLabel: p.rangeLabel, minGalpon: p.minGalpon, maxGalpon: p.maxGalpon }];
    const splitBySection = sections.length > 1;

    const renderedSections = sections.map((sec) => ({
      sec,
      rendered: buildPlantSectionRender(p, sec, byNum, recentCutoff, isToday, fecha, agesMap)
    }));
    const diffP = renderedSections.reduce((s, item) => s + item.rendered.diff, 0);

    const innerHtml = renderedSections.map(({ sec, rendered }) => {
      if (!splitBySection) {
        return `<div class="galpones-grid">${rendered.cardsHtml}</div>`;
      }
      const secBadge = getSourceBadgeMeta(rendered.source);
      const pxFreshness = isToday ? getTimestampFreshnessMeta(rendered.latestUpdatedAt, Date.now(), true) : null;
      const pxLedHtml = pxFreshness
        ? `<span class="plant-led sec-led ${pxFreshness.cls}" data-led-ts="${escapeHtml(pxFreshness.tsIso || '')}" title="${escapeHtml(pxFreshness.title)}"></span>`
        : '';
      return `
        <div class="prod-subsection">
          <div class="prod-subhead">
            <span class="prod-sub-title">${escapeHtml(sec.title)} (${sec.rangeLabel})</span>
            <div class="prod-sub-right">
              ${pxLedHtml}
              <span class="src-pill ${secBadge.cls}">${secBadge.text}</span>
              <span>${rendered.total.toLocaleString()} huevos</span>
              ${rendered.diff > 0 ? `<span class="pb-diff">(+${rendered.diff.toLocaleString()})</span>` : ''}
            </div>
          </div>
          <div class="galpones-grid">${rendered.cardsHtml}</div>
        </div>
      `;
    }).join('');

    return `
      <div class="plant-section">
        <div class="plant-section-header">
          <div class="plant-section-title">
            <span class="plant-dot dot-${p.id}"></span>
            <span>${p.name}</span>
            <span class="panel-sub">(${p.rangeLabel} · ${p.subtitle})</span>
          </div>
          <div class="plant-section-right">
            ${secLedHtml}
            <span class="src-pill ${badge.cls}">${badge.text}</span>
            <div><strong>${totalP.toLocaleString()}</strong> huevos</div>
            ${diffP > 0 ? `<span class="pb-diff">(+${diffP.toLocaleString()})</span>` : ''}
          </div>
        </div>
        ${innerHtml}
      </div>
    `;
  }).join('');

  document.getElementById('contenedorGalponesPorPlanta').innerHTML = sectionsHtml;
  document.getElementById('totalDiaSeleccionado').textContent = totalVisible.toLocaleString();
}

window.selectPlantFilter = (plantaId) => {
  State.selectedPlant = State.selectedPlant === plantaId ? 'TODAS' : plantaId;
  syncPlantPillsUI();
  populateGalponFilter();
  renderAllFromSqlite();
};

function syncPlantPillsUI() {
  document.querySelectorAll('#plantPills .plant-pill').forEach((b) => {
    b.classList.toggle('active', b.dataset.planta === State.selectedPlant);
  });
}

function populateGalponFilter() {
  const select = document.getElementById('filtroGalpon');
  const prev = select.value;
  const opts = ['<option value="0">Todos los Galpones</option>'];

  if (State.selectedPlant === 'TODAS') {
    for (let n = 1; n <= 30; n++) {
      opts.push(`<option value="${n}">Galpón ${n}</option>`);
    }
  } else {
    const p = getPlantConfig(State.selectedPlant);
    for (let n = p.minGalpon; n <= p.maxGalpon; n++) {
      opts.push(`<option value="${n}">Galpón ${n}</option>`);
    }
  }
  select.innerHTML = opts.join('');
  if (Array.from(select.options).some((o) => o.value === prev)) {
    select.value = prev;
  }
}

function renderConsolidado() {
  const mode = document.getElementById('selectAgrupar').value;
  const rows = State.filteredRows;
  const thead = document.getElementById('theadConsolidado');
  const tbody = document.getElementById('tbodyConsolidado');

  let totalGlobal = 0;

  if (mode === 'dia_galpon') {
    thead.innerHTML = `
      <tr>
        <th>Fecha</th>
        <th>Planta</th>
        <th>Galpón</th>
        <th>Código</th>
        <th class="text-right">Total Producido</th>
      </tr>`;

    tbody.innerHTML = rows.length === 0
      ? `<tr><td colspan="5" style="text-align:center;padding:20px;color:#64748b;">Sin registros en SQLite para el filtro seleccionado.</td></tr>`
      : rows.map((r) => {
          totalGlobal += Number(r.total_produccion || 0);
          return `
            <tr>
              <td><strong>${r.fecha}</strong></td>
              <td><span class="badge badge-${r.planta}">${escapeHtml(getPlantDisplayName(r.planta))}</span></td>
              <td>${escapeHtml(r.nombre_galpon)}</td>
              <td>${escapeHtml(r.codigo_galpon)}</td>
              <td class="text-right"><strong>${Number(r.total_produccion).toLocaleString()}</strong></td>
            </tr>`;
        }).join('');
    document.getElementById('footerTotalRegistros').textContent = `Total registros: ${rows.length}`;
  } else if (mode === 'dia_planta') {
    const map = new Map();
    for (const r of rows) {
      const k = `${r.fecha}|${r.planta}`;
      if (!map.has(k)) map.set(k, { fecha: r.fecha, planta: r.planta, total: 0, galpones: 0 });
      const it = map.get(k);
      it.total += Number(r.total_produccion || 0);
      if (Number(r.total_produccion || 0) > 0) it.galpones++;
    }
    const list = Array.from(map.values()).sort((a, b) => b.fecha.localeCompare(a.fecha) || a.planta.localeCompare(b.planta));
    thead.innerHTML = `
      <tr>
        <th>Fecha</th>
        <th>Planta</th>
        <th class="text-right">Galpones Activos</th>
        <th class="text-right">Total Producido</th>
      </tr>`;
    tbody.innerHTML = list.length === 0
      ? `<tr><td colspan="4" style="text-align:center;padding:20px;color:#64748b;">Sin registros en SQLite.</td></tr>`
      : list.map((x) => {
          totalGlobal += x.total;
          return `
            <tr>
              <td><strong>${x.fecha}</strong></td>
              <td><span class="badge badge-${x.planta}">${escapeHtml(getPlantDisplayName(x.planta))}</span></td>
              <td class="text-right">${x.galpones}</td>
              <td class="text-right"><strong>${x.total.toLocaleString()}</strong></td>
            </tr>`;
        }).join('');
    document.getElementById('footerTotalRegistros').textContent = `Total registros: ${list.length}`;
  } else {
    const grouped = aggregateByPeriod(rows, mode);
    thead.innerHTML = `
      <tr>
        <th>Período</th>
        <th class="text-right">FANCOM 1</th>
        <th class="text-right">FANCOM 2</th>
        <th class="text-right">HOTRACO PALMAS</th>
        <th class="text-right">Total Cauca</th>
      </tr>`;

    tbody.innerHTML = grouped.length === 0
      ? `<tr><td colspan="5" style="text-align:center;padding:20px;color:#64748b;">Sin registros en SQLite para el filtro seleccionado.</td></tr>`
      : grouped.map((g) => {
          totalGlobal += g.total;
          return `
            <tr>
              <td><strong>${escapeHtml(g.periodo)}</strong></td>
              <td class="text-right">${g.ALKA1.toLocaleString()}</td>
              <td class="text-right">${g.ALKA2.toLocaleString()}</td>
              <td class="text-right">${g.PALMAS.toLocaleString()}</td>
              <td class="text-right"><strong>${g.total.toLocaleString()}</strong></td>
            </tr>`;
        }).join('');
    document.getElementById('footerTotalRegistros').textContent = `Total períodos: ${grouped.length}`;
  }

  document.getElementById('footerTotalHuevos').textContent = `Total: ${totalGlobal.toLocaleString()} Huevos`;
  updateStackedChart(rows, mode);
}

function aggregateByPeriod(rows, mode) {
  const map = new Map();
  for (const r of rows) {
    let key = r.fecha;
    if (mode === 'mes') key = r.fecha.slice(0, 7);
    else if (mode === 'semana') key = getIsoWeekLabel(r.fecha);

    if (!map.has(key)) {
      map.set(key, { periodo: key, ALKA1: 0, ALKA2: 0, PALMAS: 0, total: 0 });
    }
    const item = map.get(key);
    const val = Number(r.total_produccion || 0);
    if (item[r.planta] !== undefined) item[r.planta] += val;
    item.total += val;
  }
  return Array.from(map.values()).sort((a, b) => b.periodo.localeCompare(a.periodo));
}

function getIsoWeekLabel(dateStr) {
  const d = new Date(dateStr + 'T12:00:00');
  const tmp = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()));
  const dayNum = tmp.getUTCDay() || 7;
  tmp.setUTCDate(tmp.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(tmp.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil((((tmp - yearStart) / 86400000) + 1) / 7);
  return `${tmp.getUTCFullYear()}-S${String(weekNo).padStart(2, '0')}`;
}

function renderDetallePorGalpon() {
  const rows = State.filteredRows;
  const map = new Map();
  let grandTotal = 0;

  const plantsToShow = State.selectedPlant === 'TODAS' ? PLANTS : PLANTS.filter((p) => p.id === State.selectedPlant);
  for (const p of plantsToShow) {
    for (let n = p.minGalpon; n <= p.maxGalpon; n++) {
      map.set(`${p.id}_${n}`, {
        planta: p.id,
        numero: n,
        codigo: `GALPON${n}`,
        nombre: `Galpón ${n}`,
        total: 0,
        dias: 0,
        maxDia: 0,
        maxFecha: '--'
      });
    }
  }

  for (const r of rows) {
    const val = Number(r.total_produccion || 0);
    grandTotal += val;
    const key = `${r.planta}_${r.numero_galpon}`;
    const item = map.get(key) || {
      planta: r.planta,
      numero: Number(r.numero_galpon),
      codigo: r.codigo_galpon,
      nombre: r.nombre_galpon,
      total: 0,
      dias: 0,
      maxDia: 0,
      maxFecha: '--'
    };
    item.codigo = r.codigo_galpon;
    item.nombre = r.nombre_galpon;
    item.total += val;
    if (val > 0) item.dias++;
    if (val > item.maxDia) {
      item.maxDia = val;
      item.maxFecha = r.fecha;
    }
    map.set(key, item);
  }

  const tbody = document.getElementById('tbodyPorGalpon');
  tbody.innerHTML = Array.from(map.values())
    .sort((a, b) => a.planta.localeCompare(b.planta) || a.numero - b.numero)
    .map((g) => {
      const prom = g.dias > 0 ? Math.round(g.total / g.dias) : 0;
      const pct = grandTotal > 0 ? ((g.total / grandTotal) * 100).toFixed(1) : '0.0';
      return `
        <tr>
          <td><span class="badge badge-${g.planta}">${escapeHtml(getPlantDisplayName(g.planta))}</span></td>
          <td><strong>${escapeHtml(g.nombre)}</strong></td>
          <td>${escapeHtml(g.codigo)}</td>
          <td class="text-right"><strong>${g.total.toLocaleString()}</strong></td>
          <td class="text-right">${prom.toLocaleString()}</td>
          <td class="text-right">${g.dias}</td>
          <td class="text-right">${g.maxDia.toLocaleString()} (${g.maxFecha})</td>
          <td class="text-right">${pct}%</td>
        </tr>`;
    }).join('');
}

function renderSqliteControlTab(sizeKb, stats) {
  const metas = CaucaSQLite.getAllImportedMeta(State.selectedPlant);
  const ageValsMap = CaucaSQLite.getAllAgeValidationsMap();
  document.getElementById('sqliteSummaryGrid').innerHTML = `
    <div class="sqlite-stat"><span>Días únicos Cauca</span><strong>${stats.diasUnicos}</strong></div>
    <div class="sqlite-stat"><span>Días con Edades validadas</span><strong>${stats.diasEdadesValidadas || 0}</strong></div>
    <div class="sqlite-stat"><span>Registros Planta-Día</span><strong>${stats.totalRegistrosImportados}</strong></div>
    <div class="sqlite-stat"><span>Cerrados (omitidos en sync)</span><strong>${stats.registrosCerrados}</strong></div>
    <div class="sqlite-stat"><span>Tamaño DB SQLite</span><strong>${sizeKb} KB</strong></div>
  `;

  const tbody = document.getElementById('tbodySqliteFechas');
  tbody.innerHTML = metas.length === 0
    ? `<tr><td colspan="9" style="text-align:center;padding:20px;color:#64748b;">Sin registros en SQLite.</td></tr>`
    : metas.map((m) => {
      const isCons = m.source_type === 'CONSOLIDADO_CAUCA' || /^CAUCA_|^CONSOLIDADO_CAUCA_/i.test(m.file_name || '');
      const srcTag = isCons
        ? '<span class="badge badge-consolidado">Consolidado</span>'
        : '<span class="badge badge-csv">CSV</span>';
      const v = ageValsMap.get(m.fecha);
      let edadCellHtml = '<span class="badge badge-live">Pendiente</span>';
      if (m.planta === 'PALMAS') {
        edadCellHtml = '<span class="badge badge-csv" title="HOTRACO PALMAS sin fuente de edad">ND</span>';
      } else if (v && Number(v.validado || 0) === 1) {
        edadCellHtml = `<span class="badge badge-ok" title="Fuente: ${escapeHtml(v.fuente || 'SQLite')}">✓ ${v.total_exactas || 0}E / ${v.total_cercanas || 0}C / ${v.total_nd || 0} ND</span>`;
      }
      return `
      <tr>
        <td><span class="badge badge-${m.planta}">${escapeHtml(getPlantDisplayName(m.planta))}</span></td>
        <td><strong>${m.fecha}</strong></td>
        <td>${escapeHtml(m.file_name)} ${srcTag}</td>
        <td>${m.cerrada === 1
          ? '<span class="badge badge-ok">Cerrada (En Caché)</span>'
          : '<span class="badge badge-live">En curso (Actualizable)</span>'}</td>
        <td>${edadCellHtml}</td>
        <td class="text-right"><strong>${Number(m.total_planta || 0).toLocaleString()}</strong></td>
        <td>${m.modified_time ? new Date(m.modified_time).toLocaleString() : '--'}</td>
        <td>${new Date(m.fecha_importacion).toLocaleString()}</td>
        <td><button class="btn-filter btn-sm" onclick="window.reimportPlantDate('${m.planta}','${m.fecha}')">Reimportar</button></td>
      </tr>`;
    }).join('');
}

window.reimportPlantDate = (planta, fecha) => {
  syncCaucaFromDrive(false, planta, fecha);
};

// =============================================================================
// CHART.JS (BARRAS APILADAS POR PLANTA)
// =============================================================================
const MAX_BARS_FOR_VALUE_LABELS = 31;

function formatChartBarValue(val) {
  const n = Number(val || 0);
  if (n >= 999500) return `${(n / 1000000).toFixed(2)} M`;
  if (n >= 100000) return `${Math.round(n / 1000)} k`;
  if (n >= 1000) return `${(n / 1000).toFixed(1)} k`;
  return `${Math.round(n)}`;
}

const barValueLabelsPlugin = {
  id: 'barValueLabels',
  afterDatasetsDraw(chart) {
    const labels = chart.data?.labels;
    const labelCount = Array.isArray(labels) ? labels.length : 0;
    if (labelCount === 0 || labelCount > MAX_BARS_FOR_VALUE_LABELS) return;

    const { ctx, chartArea } = chart;
    if (!chartArea) return;

    const isStacked = !!chart.options?.scales?.y?.stacked;
    const datasets = chart.data?.datasets || [];
    const fontFamily = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';

    ctx.save();
    ctx.textAlign = 'center';

    if (!isStacked) {
      for (let dsIdx = 0; dsIdx < datasets.length; dsIdx++) {
        if (!chart.isDatasetVisible(dsIdx)) continue;
        const meta = chart.getDatasetMeta(dsIdx);
        if (!meta || meta.hidden) continue;

        for (let i = 0; i < labelCount; i++) {
          const raw = datasets[dsIdx].data?.[i];
          const val = Number(raw || 0);
          if (raw === null || raw === undefined || val <= 0) continue;

          const bar = meta.data?.[i];
          if (!bar || bar.skip) continue;
          const barW = Math.abs(bar.width || 0);
          if (barW < 18) continue;

          ctx.font = `700 ${barW < 28 ? 8.5 : (barW < 40 ? 9.5 : 10.5)}px ${fontFamily}`;
          ctx.fillStyle = '#0f172a';
          ctx.textBaseline = 'bottom';
          const textY = Math.max(chartArea.top + 12, bar.y - 4);
          ctx.fillText(formatChartBarValue(val), bar.x, textY);
        }
      }
      ctx.restore();
      return;
    }

    for (let i = 0; i < labelCount; i++) {
      let total = 0;
      let topMostY = Infinity;
      let centerX = null;
      let refWidth = 0;
      const segments = [];

      for (let dsIdx = 0; dsIdx < datasets.length; dsIdx++) {
        if (!chart.isDatasetVisible(dsIdx)) continue;
        const meta = chart.getDatasetMeta(dsIdx);
        if (!meta || meta.hidden) continue;

        const raw = datasets[dsIdx].data?.[i];
        const val = Number(raw || 0);
        if (raw === null || raw === undefined || val <= 0) continue;

        const bar = meta.data?.[i];
        if (!bar || bar.skip) continue;

        total += val;
        if (bar.y < topMostY) topMostY = bar.y;
        if (centerX === null) centerX = bar.x;
        refWidth = Math.max(refWidth, Math.abs(bar.width || 0));

        const segH = Math.abs((bar.base ?? bar.y) - bar.y);
        segments.push({ dsIdx, val, bar, segH });
      }

      if (total <= 0 || centerX === null || !Number.isFinite(topMostY)) continue;

      if (segments.length > 1) {
        for (const seg of segments) {
          const segW = Math.abs(seg.bar.width || 0);
          if (seg.segH < 20 || segW < 34) continue;

          const midY = (seg.bar.y + (seg.bar.base ?? seg.bar.y)) / 2;
          ctx.font = `700 ${segW < 54 ? 9.5 : 10.5}px ${fontFamily}`;
          // Texto oscuro sobre amarillo/naranja (FANCOM 2) y blanco sobre azul/verde
          ctx.fillStyle = seg.dsIdx === 1 ? '#0f172a' : '#ffffff';
          ctx.textBaseline = 'middle';
          ctx.fillText(formatChartBarValue(seg.val), seg.bar.x, midY);
        }
      }

      ctx.font = `800 ${refWidth < 26 ? 8.5 : (refWidth < 36 ? 9.5 : (refWidth < 44 ? 10 : 11))}px ${fontFamily}`;
      ctx.fillStyle = '#0f172a';
      ctx.textBaseline = 'bottom';
      const totalY = Math.max(chartArea.top + 12, topMostY - 5);
      ctx.fillText(formatChartBarValue(total), centerX, totalY);
    }

    ctx.restore();
  }
};

function initChart() {
  const ctx = document.getElementById('canvasChartConsolidado').getContext('2d');
  State.chart = new Chart(ctx, {
    type: 'bar',
    plugins: [barValueLabelsPlugin],
    data: {
      labels: [],
      datasets: [
        { label: 'FANCOM 1', data: [], backgroundColor: '#2563eb', borderRadius: 3 },
        { label: 'FANCOM 2', data: [], backgroundColor: '#f59e0b', borderRadius: 3 },
        { label: 'HOTRACO PALMAS', data: [], backgroundColor: '#2e9e22', borderRadius: 3 }
      ]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'top' },
        tooltip: {
          callbacks: {
            label: (ctx) => {
              if (ctx.raw === null || ctx.raw === undefined) return null;
              const val = Number(ctx.parsed?.y || 0);
              return ` ${ctx.dataset.label}: ${val.toLocaleString()} huevos`;
            },
            footer: (items) => {
              if (!items || items.length === 0) return '';
              const chart = items[0].chart;
              const idx = items[0].dataIndex;
              let nonNullCount = 0;
              let total = 0;
              chart.data.datasets.forEach((ds, i) => {
                if (chart.isDatasetVisible(i) && ds.data[idx] !== null && ds.data[idx] !== undefined) {
                  nonNullCount++;
                  total += Number(ds.data[idx] || 0);
                }
              });
              if (nonNullCount <= 1) return '';
              return `Total: ${total.toLocaleString()} huevos`;
            }
          }
        }
      },
      scales: {
        x: { stacked: true, grid: { display: false } },
        y: {
          stacked: true,
          beginAtZero: true,
          ticks: { callback: (v) => (v >= 1000 ? `${Math.round(v / 1000)}k` : v) }
        }
      }
    }
  });
}

function updateStackedChart(rows, mode) {
  if (!State.chart) return;

  const titleEl = document.getElementById('lblChartTitle');
  const wrapperEl = document.querySelector('#chartScrollBox .chart-wrapper');
  const plantOrder = { ALKA1: 1, ALKA2: 2, PALMAS: 3 };
  const plantShort = { ALKA1: 'F1', ALKA2: 'F2', PALMAS: 'HP' };

  const visibleIds = new Set(
    (State.selectedPlant === 'TODAS' ? PLANTS : PLANTS.filter((p) => p.id === State.selectedPlant)).map((p) => p.id)
  );
  State.chart.data.datasets[0].hidden = !visibleIds.has('ALKA1');
  State.chart.data.datasets[1].hidden = !visibleIds.has('ALKA2');
  State.chart.data.datasets[2].hidden = !visibleIds.has('PALMAS');

  let count = 0;
  let minWidthPx = 0;

  if (mode === 'dia_galpon') {
    const sorted = rows
      .slice()
      .sort((a, b) => a.fecha.localeCompare(b.fecha) || (plantOrder[a.planta] || 9) - (plantOrder[b.planta] || 9) || Number(a.numero_galpon) - Number(b.numero_galpon));

    count = sorted.length;
    State.chart.options.scales.x.stacked = true;
    State.chart.options.scales.y.stacked = true;
    State.chart.options.scales.x.ticks = { autoSkip: false, maxRotation: 60, minRotation: 40, font: { size: 10 } };

    State.chart.data.labels = sorted.map((r) => `${r.fecha.slice(5)} · ${plantShort[r.planta] || r.planta} G${r.numero_galpon}`);
    State.chart.data.datasets[0].data = sorted.map((r) => (r.planta === 'ALKA1' ? Number(r.total_produccion || 0) : null));
    State.chart.data.datasets[1].data = sorted.map((r) => (r.planta === 'ALKA2' ? Number(r.total_produccion || 0) : null));
    State.chart.data.datasets[2].data = sorted.map((r) => (r.planta === 'PALMAS' ? Number(r.total_produccion || 0) : null));

    if (count > 15 && count <= MAX_BARS_FOR_VALUE_LABELS) {
      minWidthPx = count * 36;
    } else if (count > 35) {
      minWidthPx = count * 20;
    }
    if (titleEl) {
      titleEl.innerHTML = `&#128202; Día, Planta y Galpón (<span id="lblPeriodosAnalizados">${count}</span> barras)`;
    }
  } else if (mode === 'dia_planta') {
    const grouped = aggregateByPeriod(rows, 'dia').reverse();
    count = grouped.length;

    State.chart.options.scales.x.stacked = false;
    State.chart.options.scales.y.stacked = false;
    State.chart.options.scales.x.ticks = { autoSkip: true, maxRotation: 0, minRotation: 0, font: { size: 11 } };

    State.chart.data.labels = grouped.map((g) => g.periodo);
    State.chart.data.datasets[0].data = grouped.map((g) => g.ALKA1);
    State.chart.data.datasets[1].data = grouped.map((g) => g.ALKA2);
    State.chart.data.datasets[2].data = grouped.map((g) => g.PALMAS);

    const barsPerDay = Math.max(1, visibleIds.size);
    if (count <= MAX_BARS_FOR_VALUE_LABELS && count * barsPerDay > 15) {
      minWidthPx = count * barsPerDay * (barsPerDay > 1 ? 30 : 42);
    } else if (count * barsPerDay > 24) {
      minWidthPx = count * barsPerDay * 22;
    }
    if (titleEl) {
      titleEl.innerHTML = `&#128202; Comparativo Día y Planta (<span id="lblPeriodosAnalizados">${count}</span> días)`;
    }
  } else {
    const chartMode = (mode === 'mes' || mode === 'semana') ? mode : 'dia';
    const grouped = aggregateByPeriod(rows, chartMode).reverse();
    count = grouped.length;

    State.chart.options.scales.x.stacked = true;
    State.chart.options.scales.y.stacked = true;
    State.chart.options.scales.x.ticks = { autoSkip: true, maxRotation: 0, minRotation: 0, font: { size: 11 } };

    State.chart.data.labels = grouped.map((g) => g.periodo);
    State.chart.data.datasets[0].data = grouped.map((g) => g.ALKA1);
    State.chart.data.datasets[1].data = grouped.map((g) => g.ALKA2);
    State.chart.data.datasets[2].data = grouped.map((g) => g.PALMAS);

    if (count > 15 && count <= MAX_BARS_FOR_VALUE_LABELS) {
      minWidthPx = count * 42;
    } else if (count > MAX_BARS_FOR_VALUE_LABELS) {
      minWidthPx = count * 28;
    }
    const labelMap = { dia: 'Consolidado por Día', semana: 'Consolidado Semanal', mes: 'Consolidado Mensual' };
    if (titleEl) {
      titleEl.innerHTML = `&#128202; ${labelMap[chartMode]} (<span id="lblPeriodosAnalizados">${count}</span> períodos)`;
    }
  }

  if (wrapperEl) {
    wrapperEl.style.minWidth = minWidthPx > 0 ? `${minWidthPx}px` : '';
  }

  State.chart.options.scales.y.grace = (count > 0 && count <= MAX_BARS_FOR_VALUE_LABELS) ? '10%' : 0;

  State.chart.resize();
  State.chart.update();
}

// =============================================================================
// EXPORTACIONES (HOY Y DISPONIBLES -> PLANO CSV Y EXCEL XLSX)
// =============================================================================
function exportPlainCsv(rows, filename) {
  if (!rows || rows.length === 0) {
    showToast('No hay datos para exportar.', 'error');
    return;
  }
  const sep = document.getElementById('selectSeparadorCsv').value || ',';
  const lines = [['Planta', 'Fecha', 'Galpon', 'Codigo_Galpon', 'Nombre_Galpon', 'Total_Produccion'].join(sep)];

  const byDate = new Map();
  for (const r of rows) {
    if (!byDate.has(r.fecha)) byDate.set(r.fecha, []);
    byDate.get(r.fecha).push(r);
  }

  for (const fecha of Array.from(byDate.keys()).sort()) {
    const dayRows = byDate.get(fecha).sort((a, b) => a.planta.localeCompare(b.planta) || a.numero_galpon - b.numero_galpon);
    let totalDiaCauca = 0;
    const subtotales = {};

    for (const r of dayRows) {
      const val = Number(r.total_produccion || 0);
      totalDiaCauca += val;
      subtotales[r.planta] = (subtotales[r.planta] || 0) + val;
      lines.push([r.planta, r.fecha, r.numero_galpon, r.codigo_galpon, r.nombre_galpon, val].join(sep));
    }

    for (const [planta, sub] of Object.entries(subtotales)) {
      lines.push([planta, fecha, 'SUBTOTAL', `TOTAL_${planta}`, `TOTAL ${planta}`, sub].join(sep));
    }
    lines.push(['CAUCA', fecha, 'TOTAL', 'TOTAL_CAUCA', 'TOTAL SECCIONAL CAUCA', totalDiaCauca].join(sep));
  }

  triggerDownload(new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' }), filename);
  showToast(`Archivo plano exportado: ${filename}`, 'success');
}

function getVisiblePlantsForExport() {
  return State.selectedPlant === 'TODAS' ? PLANTS : PLANTS.filter((p) => p.id === State.selectedPlant);
}

function buildGalponDividedSheets(rows) {
  const datesAsc = Array.from(new Set(rows.map((r) => r.fecha))).sort();
  const isMultiDay = datesAsc.length > 1;
  const visiblePlants = getVisiblePlantsForExport();
  const galponFilter = Number(document.getElementById('filtroGalpon')?.value || 0);

  const byPlantDateGalpon = new Map();
  const galponMeta = new Map();
  for (const r of rows) {
    const key = `${r.planta}|${r.fecha}`;
    if (!byPlantDateGalpon.has(key)) byPlantDateGalpon.set(key, new Map());
    const num = Number(r.numero_galpon);
    byPlantDateGalpon.get(key).set(num, Number(r.total_produccion || 0));

    const metaKey = `${r.planta}|${num}`;
    if (!galponMeta.has(metaKey)) {
      galponMeta.set(metaKey, {
        codigo: r.codigo_galpon || `GALPON${num}`,
        nombre: r.nombre_galpon || `Galpón ${num}`
      });
    }
  }

  const colHeaders = ['Planta', 'Galpon', 'Codigo', 'Nombre', ...datesAsc, ...(isMultiDay ? ['Total'] : [])];
  const aoa = [];
  const plantSheets = [];
  const caucaByDate = new Map(datesAsc.map((f) => [f, 0]));

  for (const p of visiblePlants) {
    const plantSubtotals = new Map(datesAsc.map((f) => [f, 0]));
    const plantRows = [];

    for (let n = p.minGalpon; n <= p.maxGalpon; n++) {
      if (galponFilter > 0 && n !== galponFilter) continue;
      const meta = galponMeta.get(`${p.id}|${n}`) || { codigo: `GALPON${n}`, nombre: `Galpón ${n}` };
      let rowTotal = 0;
      const dateVals = datesAsc.map((f) => {
        const val = byPlantDateGalpon.get(`${p.id}|${f}`)?.get(n) || 0;
        rowTotal += val;
        plantSubtotals.set(f, plantSubtotals.get(f) + val);
        caucaByDate.set(f, caucaByDate.get(f) + val);
        return val;
      });
      plantRows.push([p.name, n, meta.codigo, meta.nombre, ...dateVals, ...(isMultiDay ? [rowTotal] : [])]);
    }

    if (plantRows.length === 0) continue;

    let plantGrandTotal = 0;
    const subtotalVals = datesAsc.map((f) => {
      const s = plantSubtotals.get(f) || 0;
      plantGrandTotal += s;
      return s;
    });
    const subtotalRow = [p.name, 'SUBTOTAL', `TOTAL_${p.id}`, `SUBTOTAL ${p.name}`, ...subtotalVals, ...(isMultiDay ? [plantGrandTotal] : [])];
    const banner = `=== ${p.name} (Galpones ${p.rangeLabel}) ===`;
    const sheetName = p.name.replace(/\s+/g, '_').slice(0, 31);

    plantSheets.push({
      sheetName,
      aoa: [[banner], colHeaders, ...plantRows, subtotalRow]
    });

    if (aoa.length > 0) aoa.push([]);
    aoa.push([banner]);
    aoa.push(colHeaders);
    for (const r of plantRows) aoa.push(r);
    aoa.push(subtotalRow);
  }

  if (plantSheets.length > 1) {
    let caucaGrandTotal = 0;
    const caucaVals = datesAsc.map((f) => {
      const s = caucaByDate.get(f) || 0;
      caucaGrandTotal += s;
      return s;
    });
    aoa.push([]);
    aoa.push(['CAUCA', 'TOTAL', 'TOTAL_CAUCA', 'TOTAL SECCIONAL CAUCA', ...caucaVals, ...(isMultiDay ? [caucaGrandTotal] : [])]);
  }

  return { aoa, plantSheets, colCount: colHeaders.length };
}

function buildPorPlantaSheets(rows) {
  const visiblePlants = getVisiblePlantsForExport();
  const datesAsc = Array.from(new Set(rows.map((r) => r.fecha))).sort();

  const dailyByPlant = new Map();
  const galponesActivosByPlant = new Map();
  const daysWithDataByPlant = new Map();
  const totalByPlant = new Map();

  for (const r of rows) {
    const val = Number(r.total_produccion || 0);
    const key = `${r.planta}|${r.fecha}`;
    dailyByPlant.set(key, (dailyByPlant.get(key) || 0) + val);
    totalByPlant.set(r.planta, (totalByPlant.get(r.planta) || 0) + val);
    if (val > 0) {
      if (!galponesActivosByPlant.has(r.planta)) galponesActivosByPlant.set(r.planta, new Set());
      galponesActivosByPlant.get(r.planta).add(Number(r.numero_galpon));
      if (!daysWithDataByPlant.has(r.planta)) daysWithDataByPlant.set(r.planta, new Set());
      daysWithDataByPlant.get(r.planta).add(r.fecha);
    }
  }

  const grandTotal = Array.from(totalByPlant.values()).reduce((a, b) => a + b, 0);
  const resumenPlanta = visiblePlants.map((p) => {
    const total = totalByPlant.get(p.id) || 0;
    const dias = daysWithDataByPlant.get(p.id)?.size || 0;
    const activos = galponesActivosByPlant.get(p.id)?.size || 0;
    const pct = grandTotal > 0 ? Number(((total / grandTotal) * 100).toFixed(2)) : 0;
    return {
      Planta: p.name,
      Galpones_Rango: p.rangeLabel,
      Dias_Con_Dato: dias,
      Galpones_Activos: activos,
      Total_Produccion: total,
      Promedio_Diario: dias > 0 ? Math.round(total / dias) : 0,
      Participacion_Pct: pct
    };
  });

  if (visiblePlants.length > 1) {
    const allDays = new Set(rows.filter((r) => Number(r.total_produccion || 0) > 0).map((r) => r.fecha)).size;
    resumenPlanta.push({
      Planta: 'TOTAL SECCIONAL CAUCA',
      Galpones_Rango: '1–30 + Hotraco Palmas',
      Dias_Con_Dato: allDays,
      Galpones_Activos: visiblePlants.reduce((s, p) => s + (galponesActivosByPlant.get(p.id)?.size || 0), 0),
      Total_Produccion: grandTotal,
      Promedio_Diario: allDays > 0 ? Math.round(grandTotal / allDays) : 0,
      Participacion_Pct: grandTotal > 0 ? 100 : 0
    });
  }

  const detalleDiarioAoa = [];
  for (const p of visiblePlants) {
    if (detalleDiarioAoa.length > 0) detalleDiarioAoa.push([]);
    detalleDiarioAoa.push([`=== ${p.name} (Galpones ${p.rangeLabel}) ===`]);
    detalleDiarioAoa.push(['Planta', 'Fecha', 'Total_Planta']);
    let sub = 0;
    for (const f of datesAsc) {
      const val = dailyByPlant.get(`${p.id}|${f}`) || 0;
      sub += val;
      detalleDiarioAoa.push([p.name, f, val]);
    }
    detalleDiarioAoa.push([p.name, 'TOTAL', sub]);
  }

  return { resumenPlanta, detalleDiarioAoa };
}

function exportExcelWorkbook(rows, filename) {
  if (!rows || rows.length === 0) {
    showToast('No hay datos para exportar.', 'error');
    return;
  }
  if (typeof XLSX === 'undefined') {
    showToast('Librería XLSX no disponible.', 'error');
    return;
  }

  const modo = document.getElementById('selectExcelModo')?.value || 'estandar';
  const applyCols = (ws, colCount) => {
    const cols = [{ wch: 16 }, { wch: 11 }, { wch: 14 }, { wch: 24 }];
    for (let i = 4; i < colCount; i++) cols.push({ wch: 13 });
    ws['!cols'] = cols;
    return ws;
  };

  const resumenCauca = aggregateByPeriod(rows, 'dia').map((g) => ({
    Fecha: g.periodo,
    ALKA_1: g.ALKA1,
    ALKA_2: g.ALKA2,
    ALKA_PALMAS: g.PALMAS,
    Total_Seccional_Cauca: g.total
  }));

  const detalle = rows
    .slice()
    .sort((a, b) => a.fecha.localeCompare(b.fecha) || a.planta.localeCompare(b.planta) || a.numero_galpon - b.numero_galpon)
    .map((r) => ({
      Planta: r.planta,
      Fecha: r.fecha,
      Galpon: r.numero_galpon,
      Codigo: r.codigo_galpon,
      Nombre: r.nombre_galpon,
      Total_Produccion: Number(r.total_produccion || 0)
    }));

  const wb = XLSX.utils.book_new();
  const galponData = (modo === 'por_galpon' || modo === 'completo') ? buildGalponDividedSheets(rows) : null;
  const plantaData = (modo === 'por_planta' || modo === 'completo') ? buildPorPlantaSheets(rows) : null;

  if (modo === 'estandar') {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(resumenCauca), 'Resumen_Cauca');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(detalle), 'Detalle_Galpones');
  } else if (modo === 'por_galpon') {
    XLSX.utils.book_append_sheet(wb, applyCols(XLSX.utils.aoa_to_sheet(galponData.aoa), galponData.colCount), 'Por_Galpon');
    for (const ps of galponData.plantSheets) {
      XLSX.utils.book_append_sheet(wb, applyCols(XLSX.utils.aoa_to_sheet(ps.aoa), galponData.colCount), ps.sheetName);
    }
  } else if (modo === 'por_planta') {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(plantaData.resumenPlanta), 'Resumen_Por_Planta');
    XLSX.utils.book_append_sheet(wb, applyCols(XLSX.utils.aoa_to_sheet(plantaData.detalleDiarioAoa), 3), 'Diario_Por_Planta');
    const galponSheets = buildGalponDividedSheets(rows);
    for (const ps of galponSheets.plantSheets) {
      XLSX.utils.book_append_sheet(wb, applyCols(XLSX.utils.aoa_to_sheet(ps.aoa), galponSheets.colCount), ps.sheetName);
    }
  } else {
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(resumenCauca), 'Resumen_Cauca');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(plantaData.resumenPlanta), 'Resumen_Por_Planta');
    XLSX.utils.book_append_sheet(wb, applyCols(XLSX.utils.aoa_to_sheet(galponData.aoa), galponData.colCount), 'Por_Galpon');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(detalle), 'Detalle_Galpones');
    for (const ps of galponData.plantSheets) {
      XLSX.utils.book_append_sheet(wb, applyCols(XLSX.utils.aoa_to_sheet(ps.aoa), galponData.colCount), ps.sheetName);
    }
  }

  const modeTagMap = {
    estandar: '',
    por_galpon: '_PorGalpon',
    por_planta: '_PorPlanta',
    completo: '_Completo'
  };
  const tag = modeTagMap[modo] || '';
  const finalName = tag && filename.endsWith('.xlsx')
    ? `${filename.slice(0, -5)}${tag}.xlsx`
    : filename;

  XLSX.writeFile(wb, finalName);
  showToast(`Excel exportado: ${finalName}`, 'success');
}

async function copyMonitorToClipboard() {
  try {
    const fecha = document.getElementById('selectFechaMonitor')?.value || getLocalDateStr();
    const incluirCero = document.getElementById('chkIncluirCero')?.checked ?? true;
    const isTodas = State.selectedPlant === 'TODAS';
    const targetPlants = isTodas ? PLANTS : PLANTS.filter((p) => p.id === State.selectedPlant);

    const allDayRows = CaucaSQLite.getDayData(fecha, 'TODAS');
    const rawByPlant = { ALKA1: [], ALKA2: [], PALMAS: [] };
    for (const r of allDayRows) {
      if (rawByPlant[r.planta]) rawByPlant[r.planta].push(r);
    }

    const lines = [];
    let totalValores = 0;

    for (const p of targetPlants) {
      const eff = getEffectivePlantDay(p.id, fecha, rawByPlant[p.id]);
      const byNum = new Map((eff.rows || []).map((r) => [Number(r.numero_galpon), Number(r.total_produccion || 0)]));
      if ((eff.rows || []).length > 0) totalValores += eff.rows.length;

      if (isTodas) {
        if (lines.length > 0) lines.push('');
        lines.push(p.name);
      }

      for (let n = p.minGalpon; n <= p.maxGalpon; n++) {
        const valor = byNum.get(n) ?? 0;
        if (valor === 0 && !incluirCero) {
          lines.push('');
        } else {
          lines.push(valor);
        }
      }
    }

    if (lines.length === 0) {
      showToast('No hay contadores disponibles para copiar.', 'error');
      return;
    }

    const textoPortapapeles = lines.join('\r\n');
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(textoPortapapeles);
    } else {
      const textArea = document.createElement('textarea');
      textArea.value = textoPortapapeles;
      textArea.style.position = 'fixed';
      textArea.style.left = '-999999px';
      textArea.style.top = '-999999px';
      document.body.appendChild(textArea);
      textArea.focus();
      textArea.select();
      document.execCommand('copy');
      textArea.remove();
    }

    const btn = document.getElementById('btnCopiarClip');
    if (btn) {
      const origHtml = btn.innerHTML;
      btn.innerHTML = '&#10003; ¡Copiado!';
      btn.classList.add('copied');
      setTimeout(() => {
        btn.innerHTML = origHtml;
        btn.classList.remove('copied');
      }, 2200);
    }

    const scopeMsg = isTodas
      ? `Todas las plantas (${fecha}) copiadas con divisiones por planta`
      : `${targetPlants[0].name} (${targetPlants[0].rangeLabel}, ${fecha}) copiado en 1 columna`;
    showToast(`${scopeMsg}${totalValores === 0 ? ' (en 0)' : ''}.`, 'success');
  } catch (err) {
    console.error('Error copiando al portapapeles:', err);
    showToast(`Error al copiar al portapapeles: ${err.message}`, 'error');
  }
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// =============================================================================
// EVENTOS
// =============================================================================
function initEventListeners() {
  document.getElementById('btnGoogleLogin').addEventListener('click', loginWithGoogle);
  document.getElementById('btnAuthAction').addEventListener('click', () => {
    if (State.accessToken) logoutGoogle();
    else showLoginModal();
  });
  document.getElementById('btnLogoutGoogle').addEventListener('click', logoutGoogle);
  document.getElementById('btnSyncDrive').addEventListener('click', () => syncCaucaFromDrive(false));

  document.querySelectorAll('#plantPills .plant-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      State.selectedPlant = btn.dataset.planta;
      syncPlantPillsUI();
      populateGalponFilter();
      renderAllFromSqlite();
    });
  });

  document.querySelectorAll('.tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (btn.dataset.tab === 'tabAjustes' && !canAccessAjustes()) return;
      document.querySelectorAll('.tab-btn').forEach((b) => b.classList.remove('active-tab'));
      document.querySelectorAll('.tab-content').forEach((c) => c.classList.add('hidden'));
      btn.classList.add('active-tab');
      document.getElementById(btn.dataset.tab).classList.remove('hidden');
      if (btn.dataset.tab === 'tabConsolidado' && State.chart) State.chart.resize();
    });
  });

  document.querySelectorAll('.quick-buttons [data-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.quick-buttons [data-preset]').forEach((b) => b.classList.remove('active-btn'));
      btn.classList.add('active-btn');
      applyPreset(btn.dataset.preset, true);
    });
  });

  document.getElementById('btnAplicarFiltro').addEventListener('click', renderAllFromSqlite);
  document.getElementById('filtroGalpon').addEventListener('change', renderAllFromSqlite);
  document.getElementById('selectAgrupar').addEventListener('change', renderConsolidado);
  document.getElementById('selectFechaMonitor').addEventListener('change', () => {
    renderMonitorView();
    const f = document.getElementById('selectFechaMonitor').value;
    const v = CaucaSQLite.getDayAgeValidation(f);
    if ((!v || Number(v.validado || 0) !== 1) && State.accessToken && Date.now() < State.tokenExpiry) {
      validateSelectedMonitorDateAges(false);
    }
  });
  document.getElementById('btnValidarEdades')?.addEventListener('click', () => validateSelectedMonitorDateAges(true));
  document.getElementById('btnToggleGrafica').addEventListener('click', () => {
    document.getElementById('chartScrollBox').classList.toggle('hidden');
  });

  // Selector de fuente del día actual (Auto / MQTT / Archivos SQLite)
  document.querySelectorAll('#hoySourceSeg .mseg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      State.hoySource = btn.dataset.source;
      localStorage.setItem(CONFIG.STORAGE_KEYS.HOY_SOURCE, State.hoySource);
      syncHoySourceButtons();
      renderAllFromSqlite();
    });
  });

  // Exportaciones y portapapeles
  document.getElementById('btnCopiarClip')?.addEventListener('click', copyMonitorToClipboard);
  document.getElementById('btnExportHoyCsv').addEventListener('click', () => {
    const today = getLocalDateStr();
    exportPlainCsv(getEffectiveTodayRows(State.selectedPlant), `KIKES_CAUCA_Hoy_${State.selectedPlant}_${today}.csv`);
  });
  document.getElementById('btnExportHoyExcel').addEventListener('click', () => {
    const today = getLocalDateStr();
    exportExcelWorkbook(getEffectiveTodayRows(State.selectedPlant), `KIKES_CAUCA_Hoy_${State.selectedPlant}_${today}.xlsx`);
  });
  document.getElementById('btnExportDispCsv').addEventListener('click', () => {
    const rows = State.filteredRows.length > 0 ? State.filteredRows : getEffectiveProductionRows(State.selectedPlant);
    exportPlainCsv(rows, `KIKES_CAUCA_Disponibles_${State.selectedPlant}_${getLocalDateStr()}.csv`);
  });
  document.getElementById('btnExportDispExcel').addEventListener('click', () => {
    const rows = State.filteredRows.length > 0 ? State.filteredRows : getEffectiveProductionRows(State.selectedPlant);
    exportExcelWorkbook(rows, `KIKES_CAUCA_Disponibles_${State.selectedPlant}_${getLocalDateStr()}.xlsx`);
  });

  // SQLite
  document.getElementById('btnForzarReimportar').addEventListener('click', () => {
    if (confirm('¿Volver a descargar todos los consolidados de Cauca y archivos CSV diarios desde Google Drive?')) {
      syncCaucaFromDrive(true);
    }
  });
  document.getElementById('btnDescargarSqlite').addEventListener('click', () => {
    const bytes = CaucaSQLite.exportDatabaseBytes();
    if (bytes) triggerDownload(new Blob([bytes], { type: 'application/x-sqlite3' }), `kikes_cauca_${getLocalDateStr()}.sqlite`);
  });
  document.getElementById('btnLimpiarSqlite').addEventListener('click', async () => {
    if (confirm('¿Vaciar toda la base de datos SQLite local de Cauca?')) {
      await CaucaSQLite.clearDatabase();
      renderAllFromSqlite();
      showToast('Base de datos SQLite vaciada.', 'info');
    }
  });

  function saveMqttSettingsFromUi(reconnect = true) {
    const enabled = document.getElementById('chkMqttEnabled')?.checked ?? true;
    localStorage.setItem(CONFIG.STORAGE_KEYS.MQTT_CFG, JSON.stringify({ enabled }));
    State.mqttCfg = loadSavedMqttCfg();
    if (reconnect) {
      connectMqttClient();
      renderAllFromSqlite();
    }
  }

  document.getElementById('btnGuardarMqtt')?.addEventListener('click', () => {
    saveMqttSettingsFromUi(true);
    showToast('Configuración LIVE guardada y reconectando.', 'success');
  });

  // Ajustes (carpetas Google Drive siempre fijas desde código)
  document.getElementById('btnGuardarAjustes').addEventListener('click', async () => {
    State.folders = loadSavedFolders();
    CaucaSQLite.updatePlantFolderId('ALKA1', State.folders.ALKA1);
    CaucaSQLite.updatePlantFolderId('ALKA2', State.folders.ALKA2);
    CaucaSQLite.updatePlantFolderId('PALMAS', State.folders.PALMAS);
    await CaucaSQLite.persist();
    const min = Math.max(0, parseInt(document.getElementById('inputAutoRefreshMin').value || '0', 10));
    State.autoRefreshMin = min;
    localStorage.setItem(CONFIG.STORAGE_KEYS.AUTO_REFRESH_MIN, String(min));
    saveMqttSettingsFromUi(true);
    restartAutoRefreshTimer();
    showToast('Ajustes de Seccional Cauca guardados.', 'success');
  });
}

function applyPreset(preset, rerender = true) {
  const hoy = new Date();
  const hoyStr = getLocalDateStr(hoy);
  let iniStr = hoyStr;
  let finStr = hoyStr;

  if (preset === 'ayer') {
    const ayer = new Date(hoy);
    ayer.setDate(ayer.getDate() - 1);
    iniStr = getLocalDateStr(ayer);
    finStr = iniStr;
  } else if (preset === '7d') {
    const d7 = new Date(hoy);
    d7.setDate(d7.getDate() - 6);
    iniStr = getLocalDateStr(d7);
  } else if (preset === 'mes') {
    iniStr = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-01`;
  } else if (preset === 'todo') {
    const bounds = CaucaSQLite.getAvailableDateBounds(State.selectedPlant);
    iniStr = bounds.minFecha || `${hoy.getFullYear()}-01-01`;
    finStr = bounds.maxFecha || hoyStr;
  }

  document.getElementById('filtroFechaInicio').value = iniStr;
  document.getElementById('filtroFechaFin').value = finStr;
  if (rerender) renderAllFromSqlite();
}

function restartAutoRefreshTimer() {
  if (State.autoRefreshTimer) {
    clearInterval(State.autoRefreshTimer);
    State.autoRefreshTimer = null;
  }
  if (State.autoRefreshMin > 0) {
    State.autoRefreshTimer = setInterval(() => {
      if (State.accessToken && Date.now() < State.tokenExpiry) {
        syncCaucaFromDrive(false);
      }
    }, State.autoRefreshMin * 60 * 1000);
  }
}

function showToast(msg, type = 'info') {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  toast.textContent = msg;
  container.appendChild(toast);
  requestAnimationFrame(() => toast.classList.add('show'));
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 250);
  }, 3200);
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
