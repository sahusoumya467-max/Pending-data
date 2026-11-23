import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MASTER_PASSWORDS = new Set(['Ganjam@123', 'Credit@123', 'Soumya@123', 'Credit@12687']);
const VALID_BRANCH_NAMES = [
  'Odagaon', 'Godipada', 'Digapahandi', 'Aska', 'Buguda', 'Gania',
  'Chhatrapur', 'Indanpur', 'Nayagarh', 'Hinjilicut', 'Surada',
  'Khalikote', 'Jagannathprasad', 'Bhanjanagar', 'Nayagarh Urban',
  'Kodala', 'Khandapada2', 'Berhampur-OD', 'Jagannath Vihar',
  'Kantilo', 'Patrapur', 'Purushottampur', 'Polasara', 'Krushnaprasad',
  'Sheragada', 'Daspalla', 'Digapahandi2', 'Chikiti', 'Sorada2', 'Beguniapada'
];
const BRANCH_LOOKUP = new Map<string, string>(
  VALID_BRANCH_NAMES.map((name) => [name.toLowerCase(), name])
);

function normalizeBranchKeyServer(label: string): string {
  return String(label || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64) || 'general';
}

interface RealtimeChatMessage {
  id: string;
  branchKey: string;
  branchLabel: string;
  senderRole: 'master' | 'branch';
  senderLabel: string;
  text: string;
  createdAtMs: number;
}

interface ConnectedDeviceState {
  deviceId: string;
  role: 'guest' | 'branch' | 'master';
  branchKey: string | null;
  branchLabel: string;
  deviceType: 'mobile' | 'tablet' | 'desktop';
  browser: string;
  connectedAtMs: number;
  isAlive: boolean;
  msgWindowStart: number;
  msgCountInWindow: number;
}

interface HttpDeviceState {
  deviceId: string;
  role: 'guest' | 'branch' | 'master';
  branchKey: string | null;
  branchLabel: string;
  deviceType: 'mobile' | 'tablet' | 'desktop';
  browser: string;
  connectedAtMs: number;
  lastSeenAtMs: number;
}

const DATA_DIR = path.join(__dirname, '.data');
const CHAT_STORE_FILE = path.join(DATA_DIR, 'branch-master-chat.json');

interface ChatStoreData {
  messagesByBranch: Record<string, RealtimeChatMessage[]>;
}

let chatStore: ChatStoreData = { messagesByBranch: {} };

function loadChatStore(): void {
  try {
    if (fs.existsSync(CHAT_STORE_FILE)) {
      const raw = fs.readFileSync(CHAT_STORE_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.messagesByBranch === 'object') {
        chatStore = parsed;
      }
    }
  } catch (err) {
    console.error('Failed to load chat store:', err);
  }
}

function saveChatStore(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
    }
    const tmpFile = `${CHAT_STORE_FILE}.tmp`;
    fs.writeFileSync(tmpFile, JSON.stringify(chatStore, null, 2), 'utf8');
    fs.renameSync(tmpFile, CHAT_STORE_FILE);
  } catch (err) {
    console.error('Failed to save chat store:', err);
  }
}

loadChatStore();

function verifyPortalPassword(password: string): {
  valid: boolean;
  role: 'master' | 'branch' | null;
  branchKey: string | null;
  branchLabel: string | null;
} {
  const trimmed = String(password || '').trim();
  if (!trimmed) {
    return { valid: false, role: null, branchKey: null, branchLabel: null };
  }
  if (MASTER_PASSWORDS.has(trimmed)) {
    return { valid: true, role: 'master', branchKey: null, branchLabel: 'MASTER' };
  }
  const canonicalBranch = BRANCH_LOOKUP.get(trimmed.toLowerCase());
  if (canonicalBranch) {
    return {
      valid: true,
      role: 'branch',
      branchKey: normalizeBranchKeyServer(canonicalBranch),
      branchLabel: canonicalBranch,
    };
  }
  return { valid: false, role: null, branchKey: null, branchLabel: null };
}

function getAllThreadSummaries() {
  return VALID_BRANCH_NAMES.map((branchLabel) => {
    const branchKey = normalizeBranchKeyServer(branchLabel);
    const list = chatStore.messagesByBranch[branchKey] || [];
    const last = list.length > 0 ? list[list.length - 1] : null;
    return {
      branchKey,
      branchLabel,
      messageCount: list.length,
      lastMessage: last ? last.text : '',
      lastSenderRole: last ? last.senderRole : null,
      lastMessageAtMs: last ? last.createdAtMs : 0,
    };
  });
}

interface FeedSource {
  id: string;
  name: string;
  category: string;
  url: string;
}

interface CurrentAffairItem {
  id: string;
  title: string;
  summary: string;
  link: string;
  source: string;
  category: string;
  image: string;
  pubDate: string;
  timestamp: number;
  dateKey: string;
  timeDisplay: string;
}

interface CurrentAffairsDayGroup {
  dateKey: string;
  dateLabel: string;
  items: CurrentAffairItem[];
}

const INDIAN_CA_FEEDS: FeedSource[] = [
  {
    id: 'hindu-national',
    name: 'The Hindu · India',
    category: 'National',
    url: 'https://www.thehindu.com/news/national/feeder/default.rss'
  },
  {
    id: 'hindu-business',
    name: 'The Hindu · Business',
    category: 'Banking & Economy',
    url: 'https://www.thehindu.com/business/feeder/default.rss'
  },
  {
    id: 'et-economy',
    name: 'Economic Times',
    category: 'Banking & Economy',
    url: 'https://economictimes.indiatimes.com/news/economy/rssfeeds/1373380680.cms'
  },
  {
    id: 'bs-economy',
    name: 'Business Standard',
    category: 'Banking & Economy',
    url: 'https://www.business-standard.com/rss/economy-policy-102.rss'
  },
  {
    id: 'livemint-economy',
    name: 'Livemint · Economy',
    category: 'Banking & Economy',
    url: 'https://www.livemint.com/rss/economy'
  },
  {
    id: 'toi-india',
    name: 'Times of India',
    category: 'National',
    url: 'https://timesofindia.indiatimes.com/rssfeeds/-2128936835.cms'
  },
  {
    id: 'hindu-science',
    name: 'The Hindu · Science & Tech',
    category: 'Science & Tech',
    url: 'https://www.thehindu.com/sci-tech/science/feeder/default.rss'
  },
  {
    id: 'hindu-world',
    name: 'The Hindu · World',
    category: 'International',
    url: 'https://www.thehindu.com/news/international/feeder/default.rss'
  }
];

let cachedPayload: {
  fetchedAt: string;
  expiresAt: number;
  sources: string[];
  totalItems: number;
  days: CurrentAffairsDayGroup[];
} | null = null;

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ')
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_m, hex) => String.fromCharCode(parseInt(hex, 16)));
}

function stripTags(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function extractTagContent(block: string, tagName: string): string {
  const regex = new RegExp(`<${tagName}[^>]*>([\\s\\S]*?)<\\/${tagName}>`, 'i');
  const match = block.match(regex);
  return match ? match[1].trim() : '';
}

function extractImageUrl(block: string, rawDescription: string): string {
  const mediaContent = block.match(/<media:content[^>]*\burl=["']([^"']+)["']/i);
  if (mediaContent && mediaContent[1]) return mediaContent[1];

  const mediaThumb = block.match(/<media:thumbnail[^>]*\burl=["']([^"']+)["']/i);
  if (mediaThumb && mediaThumb[1]) return mediaThumb[1];

  const enclosureImg = block.match(/<enclosure[^>]*\burl=["']([^"']+)["'][^>]*>/i);
  if (enclosureImg && enclosureImg[1]) return enclosureImg[1];

  const decodedDesc = decodeHtmlEntities(rawDescription);
  const imgTag = decodedDesc.match(/<img[^>]*\bsrc=["']([^"']+)["']/i);
  if (imgTag && imgTag[1]) return imgTag[1];

  const imgFallback = block.match(/<img[^>]*\bsrc=["']([^"']+)["']/i);
  if (imgFallback && imgFallback[1]) return imgFallback[1];

  return '';
}

function formatDateInIst(ts: number): { dateKey: string; dateLabel: string; timeDisplay: string } {
  const dateObj = new Date(ts);
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(dateObj);

  const year = parts.find((p) => p.type === 'year')?.value || '2026';
  const month = parts.find((p) => p.type === 'month')?.value || '01';
  const day = parts.find((p) => p.type === 'day')?.value || '01';
  const dateKey = `${year}-${month}-${day}`;

  const dateLabel = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).format(dateObj);

  const timeDisplay = new Intl.DateTimeFormat('en-IN', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true
  }).format(dateObj);

  return { dateKey, dateLabel, timeDisplay };
}

function getTodayAndYesterdayIstKeys(): { todayKey: string; yesterdayKey: string } {
  const now = Date.now();
  const todayKey = formatDateInIst(now).dateKey;
  const yesterdayKey = formatDateInIst(now - 24 * 60 * 60 * 1000).dateKey;
  return { todayKey, yesterdayKey };
}

async function fetchSingleFeed(feed: FeedSource): Promise<CurrentAffairItem[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const response = await fetch(feed.url, {
      signal: controller.signal,
      headers: {
        'User-Agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
        Accept: 'application/rss+xml, application/xml, text/xml, */*'
      }
    });
    if (!response.ok) return [];
    const xml = await response.text();
    const itemMatches = xml.match(/<item\b[\s\S]*?<\/item>/gi) || [];

    const items: CurrentAffairItem[] = [];
    for (let i = 0; i < Math.min(itemMatches.length, 18); i++) {
      const block = itemMatches[i];
      const rawTitle = extractTagContent(block, 'title');
      const rawLink = extractTagContent(block, 'link');
      const rawDesc = extractTagContent(block, 'description');
      const rawContent = extractTagContent(block, 'content:encoded');
      const rawPubDate = extractTagContent(block, 'pubDate');

      const title = stripTags(decodeHtmlEntities(rawTitle));
      const link = decodeHtmlEntities(rawLink).trim();
      if (!title || !link || !link.startsWith('http')) continue;

      const summaryRaw = stripTags(decodeHtmlEntities(rawDesc || rawContent));
      const summary =
        summaryRaw.length > 240 ? `${summaryRaw.slice(0, 237).trim()}...` : summaryRaw;

      const image = extractImageUrl(block, rawDesc || rawContent);
      const parsedTs = rawPubDate ? Date.parse(rawPubDate) : NaN;
      const timestamp = Number.isFinite(parsedTs) ? parsedTs : Date.now() - i * 60000;
      const { dateKey, timeDisplay } = formatDateInIst(timestamp);

      items.push({
        id: `${feed.id}-${i}-${Buffer.from(link).toString('base64').slice(0, 12)}`,
        title,
        summary: summary || `Latest Indian ${feed.category.toLowerCase()} update reported by ${feed.name}.`,
        link,
        source: feed.name,
        category: feed.category,
        image,
        pubDate: rawPubDate || new Date(timestamp).toUTCString(),
        timestamp,
        dateKey,
        timeDisplay
      });
    }
    return items;
  } catch {
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

async function aggregateCurrentAffairs(forceRefresh = false) {
  const now = Date.now();
  if (!forceRefresh && cachedPayload && cachedPayload.expiresAt > now) {
    return cachedPayload;
  }

  const results = await Promise.all(INDIAN_CA_FEEDS.map((f) => fetchSingleFeed(f)));
  const flat = results.flat();

  const seenTitles = new Set<string>();
  const deduped: CurrentAffairItem[] = [];

  flat.sort((a, b) => b.timestamp - a.timestamp);
  for (const item of flat) {
    const key = item.title.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 64);
    if (!key || seenTitles.has(key)) continue;
    seenTitles.add(key);
    deduped.push(item);
  }

  const { todayKey, yesterdayKey } = getTodayAndYesterdayIstKeys();
  const groupMap = new Map<string, CurrentAffairsDayGroup>();

  for (const item of deduped) {
    let group = groupMap.get(item.dateKey);
    if (!group) {
      const { dateLabel } = formatDateInIst(item.timestamp);
      let decoratedLabel = dateLabel;
      if (item.dateKey === todayKey) {
        decoratedLabel = `Today · ${dateLabel}`;
      } else if (item.dateKey === yesterdayKey) {
        decoratedLabel = `Yesterday · ${dateLabel}`;
      }
      group = {
        dateKey: item.dateKey,
        dateLabel: decoratedLabel,
        items: []
      };
      groupMap.set(item.dateKey, group);
    }
    group.items.push(item);
  }

  const days = Array.from(groupMap.values()).sort((a, b) =>
    b.dateKey.localeCompare(a.dateKey)
  );

  if (deduped.length === 0 && cachedPayload && cachedPayload.totalItems > 0) {
    return {
      ...cachedPayload,
      expiresAt: now + 60 * 1000
    };
  }

  const activeSources = Array.from(new Set(deduped.map((d) => d.source)));

  cachedPayload = {
    fetchedAt: new Date(now).toISOString(),
    expiresAt: now + 5 * 60 * 1000,
    sources: activeSources,
    totalItems: deduped.length,
    days
  };

  return cachedPayload;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '64kb' }));
  app.use(express.text({ type: 'text/plain', limit: '8kb' }));

  const PORT = Number(process.env.PORT) || 3000;
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws/live' });

  const clients = new Map<WebSocket, ConnectedDeviceState>();
  const httpDevices = new Map<string, HttpDeviceState>();
  const httpRateLimits = new Map<string, { windowStart: number; count: number }>();
  const HTTP_DEVICE_TTL_MS = 35_000;

  function sanitizeDeviceId(raw: unknown): string {
    return String(raw || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  }

  function sanitizeDeviceType(raw: unknown): 'mobile' | 'tablet' | 'desktop' {
    const dt = String(raw || '');
    if (dt === 'mobile' || dt === 'tablet' || dt === 'desktop') return dt;
    return 'desktop';
  }

  function sanitizeBrowser(raw: unknown): string {
    return String(raw || '').trim().slice(0, 32) || 'Browser';
  }

  function pruneStaleHttpDevices(): boolean {
    const now = Date.now();
    let changed = false;
    for (const [id, dev] of httpDevices.entries()) {
      if (now - dev.lastSeenAtMs > HTTP_DEVICE_TTL_MS) {
        httpDevices.delete(id);
        changed = true;
      }
    }
    for (const [id, rl] of httpRateLimits.entries()) {
      if (now - rl.windowStart > 60_000) {
        httpRateLimits.delete(id);
      }
    }
    return changed;
  }

  function upsertHttpDevice(params: {
    deviceId: string;
    deviceType?: unknown;
    browser?: unknown;
    role?: 'guest' | 'branch' | 'master';
    branchKey?: string | null;
    branchLabel?: string;
    forceResetToGuest?: boolean;
  }): boolean {
    const cleanId = sanitizeDeviceId(params.deviceId);
    if (!cleanId) return false;
    const now = Date.now();
    const existing = httpDevices.get(cleanId);
    const nextRole = params.forceResetToGuest
      ? 'guest'
      : params.role ?? existing?.role ?? 'guest';
    const nextBranchKey = params.forceResetToGuest
      ? null
      : params.role !== undefined
        ? (params.branchKey ?? null)
        : (existing?.branchKey ?? null);
    const nextBranchLabel = params.forceResetToGuest
      ? 'Login Screen'
      : params.role !== undefined
        ? (params.branchLabel || 'Login Screen')
        : (existing?.branchLabel || 'Login Screen');

    const nextDeviceType = params.deviceType !== undefined
      ? sanitizeDeviceType(params.deviceType)
      : (existing?.deviceType ?? 'desktop');
    const nextBrowser = params.browser !== undefined
      ? sanitizeBrowser(params.browser)
      : (existing?.browser ?? 'Browser');

    const changed =
      !existing ||
      existing.role !== nextRole ||
      existing.branchKey !== nextBranchKey ||
      existing.branchLabel !== nextBranchLabel ||
      existing.deviceType !== nextDeviceType ||
      existing.browser !== nextBrowser;

    httpDevices.set(cleanId, {
      deviceId: cleanId,
      role: nextRole,
      branchKey: nextBranchKey,
      branchLabel: nextBranchLabel,
      deviceType: nextDeviceType,
      browser: nextBrowser,
      connectedAtMs: existing?.connectedAtMs ?? now,
      lastSeenAtMs: now,
    });

    // Keep any matching open WebSocket state synchronized with the same deviceId
    for (const wsState of clients.values()) {
      if (wsState.deviceId === cleanId) {
        if (params.forceResetToGuest) {
          wsState.role = 'guest';
          wsState.branchKey = null;
          wsState.branchLabel = 'Login Screen';
        } else if (params.role && params.role !== 'guest') {
          wsState.role = params.role;
          wsState.branchKey = params.branchKey ?? null;
          wsState.branchLabel = params.branchLabel || wsState.branchLabel;
        }
      }
    }

    return changed;
  }

  function buildPresenceSnapshot() {
    pruneStaleHttpDevices();
    const byDeviceId = new Map<
      string,
      {
        deviceId: string;
        role: 'guest' | 'branch' | 'master';
        branchLabel: string;
        deviceType: 'mobile' | 'tablet' | 'desktop';
        browser: string;
        connectedAtMs: number;
      }
    >();

    for (const dev of httpDevices.values()) {
      byDeviceId.set(dev.deviceId, {
        deviceId: dev.deviceId,
        role: dev.role,
        branchLabel: dev.branchLabel,
        deviceType: dev.deviceType,
        browser: dev.browser,
        connectedAtMs: dev.connectedAtMs,
      });
    }

    for (const [ws, state] of clients.entries()) {
      if (ws.readyState !== WebSocket.OPEN) continue;
      const existing = byDeviceId.get(state.deviceId);
      if (existing) {
        const useWsRole = state.role !== 'guest' || existing.role === 'guest';
        byDeviceId.set(state.deviceId, {
          deviceId: state.deviceId,
          role: useWsRole ? state.role : existing.role,
          branchLabel: useWsRole ? state.branchLabel : existing.branchLabel,
          deviceType: state.deviceType || existing.deviceType,
          browser: state.browser || existing.browser,
          connectedAtMs: Math.min(state.connectedAtMs, existing.connectedAtMs),
        });
      } else {
        byDeviceId.set(state.deviceId, {
          deviceId: state.deviceId,
          role: state.role,
          branchLabel: state.branchLabel,
          deviceType: state.deviceType,
          browser: state.browser,
          connectedAtMs: state.connectedAtMs,
        });
      }
    }

    const devices = Array.from(byDeviceId.values());
    let masterOnlineCount = 0;
    let branchOnlineCount = 0;
    let guestOnlineCount = 0;
    const onlineBranches = new Set<string>();

    for (const d of devices) {
      if (d.role === 'master') masterOnlineCount += 1;
      else if (d.role === 'branch') {
        branchOnlineCount += 1;
        onlineBranches.add(d.branchLabel);
      } else {
        guestOnlineCount += 1;
      }
    }

    return {
      liveDeviceCount: devices.length,
      masterOnlineCount,
      branchOnlineCount,
      guestOnlineCount,
      onlineBranches: Array.from(onlineBranches).sort(),
      devices,
    };
  }

  function sendJson(ws: WebSocket, payload: Record<string, unknown>) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  function broadcastPresence() {
    const snapshot = buildPresenceSnapshot();
    const raw = JSON.stringify({ type: 'presence:update', snapshot });
    for (const ws of clients.keys()) {
      if (ws.readyState === WebSocket.OPEN) {
        ws.send(raw);
      }
    }
  }

  function appendAndBroadcastMessage(params: {
    senderRole: 'master' | 'branch';
    senderBranchKey: string | null;
    senderBranchLabel: string;
    requestedBranchKey?: string;
    text: string;
    rawId?: string;
  }): { ok: true; message: RealtimeChatMessage; duplicate?: boolean } | { ok: false; error: string } {
    const text = String(params.text || '').trim().slice(0, 1000);
    if (!text) {
      return { ok: false, error: 'Message text cannot be empty.' };
    }

    let targetBranchKey = '';
    let targetBranchLabel = '';

    if (params.senderRole === 'branch' && params.senderBranchKey) {
      targetBranchKey = params.senderBranchKey;
      targetBranchLabel = params.senderBranchLabel;
    } else if (params.senderRole === 'master') {
      const requestedKey = normalizeBranchKeyServer(String(params.requestedBranchKey || ''));
      const matchedBranch = VALID_BRANCH_NAMES.find(
        (b) => normalizeBranchKeyServer(b) === requestedKey
      );
      if (!matchedBranch) {
        return { ok: false, error: 'Invalid target branch selected.' };
      }
      targetBranchKey = requestedKey;
      targetBranchLabel = matchedBranch;
    } else {
      return { ok: false, error: 'Unauthorized chat session.' };
    }

    const now = Date.now();
    const cleanId = String(params.rawId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
    const msgId = cleanId || `msg_${now}_${Math.random().toString(36).slice(2, 7)}`;

    const existingList = chatStore.messagesByBranch[targetBranchKey] || [];
    const existingMsg = existingList.find((m) => m.id === msgId);
    if (existingMsg) {
      return { ok: true, message: existingMsg, duplicate: true };
    }

    const message: RealtimeChatMessage = {
      id: msgId,
      branchKey: targetBranchKey,
      branchLabel: targetBranchLabel,
      senderRole: params.senderRole,
      senderLabel: params.senderRole === 'master' ? 'MASTER' : params.senderBranchLabel,
      text,
      createdAtMs: now,
    };

    existingList.push(message);
    if (existingList.length > 300) {
      existingList.splice(0, existingList.length - 300);
    }
    chatStore.messagesByBranch[targetBranchKey] = existingList;
    saveChatStore();

    const outgoing = JSON.stringify({ type: 'chat:message', message });
    for (const [peerWs, peerState] of clients.entries()) {
      if (peerWs.readyState !== WebSocket.OPEN) continue;
      const isMasterPeer = peerState.role === 'master';
      const isTargetBranchPeer =
        peerState.role === 'branch' && peerState.branchKey === targetBranchKey;
      if (isMasterPeer || isTargetBranchPeer) {
        peerWs.send(outgoing);
      }
    }

    return { ok: true, message };
  }

  wss.on('connection', (ws) => {
    const initialState: ConnectedDeviceState = {
      deviceId: `dev_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      role: 'guest',
      branchKey: null,
      branchLabel: 'Login Screen',
      deviceType: 'desktop',
      browser: 'Browser',
      connectedAtMs: Date.now(),
      isAlive: true,
      msgWindowStart: Date.now(),
      msgCountInWindow: 0,
    };
    clients.set(ws, initialState);
    broadcastPresence();

    ws.on('pong', () => {
      const state = clients.get(ws);
      if (state) state.isAlive = true;
    });

    ws.on('message', (rawBuf) => {
      const state = clients.get(ws);
      if (!state) return;

      let data: Record<string, unknown>;
      try {
        data = JSON.parse(rawBuf.toString('utf8'));
      } catch {
        return;
      }

      const type = String(data.type || '');

      if (type === 'presence:hello') {
        const rawId = sanitizeDeviceId(data.deviceId);
        if (rawId) state.deviceId = rawId;
        state.deviceType = sanitizeDeviceType(data.deviceType);
        state.browser = sanitizeBrowser(data.browser);
        broadcastPresence();
        return;
      }

      if (type === 'chat:logout') {
        state.role = 'guest';
        state.branchKey = null;
        state.branchLabel = 'Login Screen';
        upsertHttpDevice({ deviceId: state.deviceId, forceResetToGuest: true });
        broadcastPresence();
        return;
      }

      if (type === 'chat:auth') {
        const authResult = verifyPortalPassword(String(data.password || ''));
        if (!authResult.valid || !authResult.role || !authResult.branchLabel) {
          sendJson(ws, {
            type: 'chat:auth:error',
            message: 'Invalid Branch Password or Master Password.',
          });
          return;
        }

        state.role = authResult.role;
        state.branchKey = authResult.branchKey;
        state.branchLabel = authResult.branchLabel;
        upsertHttpDevice({
          deviceId: state.deviceId,
          deviceType: state.deviceType,
          browser: state.browser,
          role: authResult.role,
          branchKey: authResult.branchKey,
          branchLabel: authResult.branchLabel,
        });

        if (authResult.role === 'master') {
          sendJson(ws, {
            type: 'chat:auth:ok',
            role: 'master',
            branchKey: null,
            branchLabel: 'MASTER',
            threads: getAllThreadSummaries(),
          });
        } else if (authResult.branchKey) {
          const history = chatStore.messagesByBranch[authResult.branchKey] || [];
          sendJson(ws, {
            type: 'chat:auth:ok',
            role: 'branch',
            branchKey: authResult.branchKey,
            branchLabel: authResult.branchLabel,
            messages: history.slice(-150),
          });
        }
        broadcastPresence();
        return;
      }

      if (type === 'chat:history:get') {
        if (state.role === 'guest') return;
        const requestedKey = normalizeBranchKeyServer(String(data.branchKey || ''));
        if (state.role === 'branch' && requestedKey !== state.branchKey) {
          return;
        }
        const history = chatStore.messagesByBranch[requestedKey] || [];
        sendJson(ws, {
          type: 'chat:history',
          branchKey: requestedKey,
          messages: history.slice(-150),
        });
        return;
      }

      if (type === 'chat:send') {
        if (state.role === 'guest') {
          sendJson(ws, {
            type: 'chat:error',
            message: 'Please unlock chat with your Branch Password or Master Password first.',
          });
          return;
        }

        // Per-socket rate limit: max 20 messages per 10 seconds
        const now = Date.now();
        if (now - state.msgWindowStart > 10000) {
          state.msgWindowStart = now;
          state.msgCountInWindow = 0;
        }
        state.msgCountInWindow += 1;
        if (state.msgCountInWindow > 20) {
          sendJson(ws, {
            type: 'chat:error',
            message: 'You are sending messages too quickly. Please wait a moment.',
          });
          return;
        }

        const result = appendAndBroadcastMessage({
          senderRole: state.role,
          senderBranchKey: state.branchKey,
          senderBranchLabel: state.branchLabel,
          requestedBranchKey: String(data.branchKey || ''),
          text: String(data.text || ''),
          rawId: String(data.id || ''),
        });
        if (!result.ok) {
          sendJson(ws, { type: 'chat:error', message: result.error });
        }
      }
    });

    ws.on('close', () => {
      clients.delete(ws);
      broadcastPresence();
    });

    ws.on('error', () => {
      clients.delete(ws);
      broadcastPresence();
    });
  });

  const heartbeatInterval = setInterval(() => {
    let changed = pruneStaleHttpDevices();
    for (const [ws, state] of clients.entries()) {
      if (!state.isAlive) {
        clients.delete(ws);
        ws.terminate();
        changed = true;
        continue;
      }
      state.isAlive = false;
      try {
        ws.ping();
      } catch {
        clients.delete(ws);
        changed = true;
      }
    }
    if (changed) broadcastPresence();
  }, 15000);

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
  });

  app.get('/api/live-status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ success: true, ...buildPresenceSnapshot() });
  });

  // HTTP REST fallback endpoints so mobile/proxy devices work identically even if WebSocket is blocked
  app.post('/api/presence/ping', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body && typeof req.body === 'object') ? req.body : {};
    const deviceId = sanitizeDeviceId(body.deviceId) || `http_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    let role: 'guest' | 'branch' | 'master' | undefined;
    let branchKey: string | null | undefined;
    let branchLabel: string | undefined;
    const forceResetToGuest = Boolean(body.logout);

    if (!forceResetToGuest && typeof body.password === 'string' && body.password.trim()) {
      const auth = verifyPortalPassword(body.password);
      if (auth.valid && auth.role && auth.branchLabel) {
        role = auth.role;
        branchKey = auth.branchKey;
        branchLabel = auth.branchLabel;
      }
    }

    const changed = upsertHttpDevice({
      deviceId,
      deviceType: body.deviceType,
      browser: body.browser,
      role,
      branchKey,
      branchLabel,
      forceResetToGuest,
    });

    if (changed) broadcastPresence();
    res.json({ success: true, snapshot: buildPresenceSnapshot() });
  });

  app.post('/api/presence/leave', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    let parsed: Record<string, unknown> = {};
    if (typeof req.body === 'string') {
      try {
        parsed = JSON.parse(req.body);
      } catch {
        parsed = {};
      }
    } else if (req.body && typeof req.body === 'object') {
      parsed = req.body as Record<string, unknown>;
    }
    const deviceId = sanitizeDeviceId(parsed.deviceId);
    if (deviceId && httpDevices.delete(deviceId)) {
      broadcastPresence();
    }
    res.json({ success: true });
  });

  app.post('/api/chat/auth', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body && typeof req.body === 'object') ? req.body : {};
    const authResult = verifyPortalPassword(String(body.password || ''));
    if (!authResult.valid || !authResult.role || !authResult.branchLabel) {
      res.status(401).json({
        success: false,
        error: 'Invalid Branch Password or Master Password.',
      });
      return;
    }

    const deviceId = sanitizeDeviceId(body.deviceId);
    if (deviceId) {
      const changed = upsertHttpDevice({
        deviceId,
        deviceType: body.deviceType,
        browser: body.browser,
        role: authResult.role,
        branchKey: authResult.branchKey,
        branchLabel: authResult.branchLabel,
      });
      if (changed) broadcastPresence();
    }

    if (authResult.role === 'master') {
      res.json({
        success: true,
        role: 'master',
        branchKey: null,
        branchLabel: 'MASTER',
        threads: getAllThreadSummaries(),
        snapshot: buildPresenceSnapshot(),
      });
      return;
    }

    const branchKey = authResult.branchKey!;
    const history = chatStore.messagesByBranch[branchKey] || [];
    res.json({
      success: true,
      role: 'branch',
      branchKey,
      branchLabel: authResult.branchLabel,
      messages: history.slice(-150),
      snapshot: buildPresenceSnapshot(),
    });
  });

  app.post('/api/chat/sync', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body && typeof req.body === 'object') ? req.body : {};
    const authResult = verifyPortalPassword(String(body.password || ''));
    if (!authResult.valid || !authResult.role || !authResult.branchLabel) {
      res.status(401).json({
        success: false,
        error: 'Invalid Branch Password or Master Password.',
      });
      return;
    }

    const deviceId = sanitizeDeviceId(body.deviceId);
    if (deviceId) {
      const changed = upsertHttpDevice({
        deviceId,
        deviceType: body.deviceType,
        browser: body.browser,
        role: authResult.role,
        branchKey: authResult.branchKey,
        branchLabel: authResult.branchLabel,
      });
      if (changed) broadcastPresence();
    }

    if (authResult.role === 'master') {
      const requestedKey = body.branchKey ? normalizeBranchKeyServer(String(body.branchKey)) : '';
      const validRequested = requestedKey && VALID_BRANCH_NAMES.some(
        (b) => normalizeBranchKeyServer(b) === requestedKey
      );
      const messages = validRequested
        ? (chatStore.messagesByBranch[requestedKey] || []).slice(-150)
        : [];
      res.json({
        success: true,
        role: 'master',
        branchKey: validRequested ? requestedKey : null,
        branchLabel: 'MASTER',
        threads: getAllThreadSummaries(),
        messages,
        snapshot: buildPresenceSnapshot(),
      });
      return;
    }

    // Strict server-side room isolation: branch can ONLY read its own thread
    const branchKey = authResult.branchKey!;
    const history = chatStore.messagesByBranch[branchKey] || [];
    res.json({
      success: true,
      role: 'branch',
      branchKey,
      branchLabel: authResult.branchLabel,
      messages: history.slice(-150),
      snapshot: buildPresenceSnapshot(),
    });
  });

  app.post('/api/chat/send', (req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    const body = (req.body && typeof req.body === 'object') ? req.body : {};
    const authResult = verifyPortalPassword(String(body.password || ''));
    if (!authResult.valid || !authResult.role || !authResult.branchLabel) {
      res.status(401).json({
        success: false,
        error: 'Please unlock chat with your Branch Password or Master Password first.',
      });
      return;
    }

    const deviceId = sanitizeDeviceId(body.deviceId) || req.ip || 'anon';
    const now = Date.now();
    const rl = httpRateLimits.get(deviceId) || { windowStart: now, count: 0 };
    if (now - rl.windowStart > 10_000) {
      rl.windowStart = now;
      rl.count = 0;
    }
    rl.count += 1;
    httpRateLimits.set(deviceId, rl);
    if (rl.count > 20) {
      res.status(429).json({
        success: false,
        error: 'You are sending messages too quickly. Please wait a moment.',
      });
      return;
    }

    if (body.deviceId) {
      const changed = upsertHttpDevice({
        deviceId,
        deviceType: body.deviceType,
        browser: body.browser,
        role: authResult.role,
        branchKey: authResult.branchKey,
        branchLabel: authResult.branchLabel,
      });
      if (changed) broadcastPresence();
    }

    const result = appendAndBroadcastMessage({
      senderRole: authResult.role,
      senderBranchKey: authResult.branchKey,
      senderBranchLabel: authResult.branchLabel,
      requestedBranchKey: String(body.branchKey || ''),
      text: String(body.text || ''),
      rawId: String(body.id || ''),
    });

    if (!result.ok) {
      res.status(400).json({ success: false, error: result.error });
      return;
    }

    res.json({
      success: true,
      message: result.message,
      duplicate: Boolean(result.duplicate),
    });
  });

  app.get('/api/current-affairs', async (req, res) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'no-store');
    try {
      const force = req.query.refresh === '1';
      const data = await aggregateCurrentAffairs(force);
      res.json({
        success: true,
        fetchedAt: data.fetchedAt,
        sources: data.sources,
        totalItems: data.totalItems,
        days: data.days
      });
    } catch (err) {
      console.error('Current affairs fetch error:', err);
      res.status(500).json({
        success: false,
        error: 'Unable to fetch Indian current affairs feeds right now.'
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa'
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
