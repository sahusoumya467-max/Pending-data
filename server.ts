import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer, WebSocket } from 'ws';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const MASTER_PASSWORDS = new Set(['Ganjam@123', 'Credit@123', 'Soumya@123']);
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
  const PORT = Number(process.env.PORT) || 3000;
  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws/live' });

  const clients = new Map<WebSocket, ConnectedDeviceState>();

  function buildPresenceSnapshot() {
    const devices: Array<{
      deviceId: string;
      role: 'guest' | 'branch' | 'master';
      branchLabel: string;
      deviceType: 'mobile' | 'tablet' | 'desktop';
      browser: string;
      connectedAtMs: number;
    }> = [];
    let masterOnlineCount = 0;
    let branchOnlineCount = 0;
    let guestOnlineCount = 0;
    const onlineBranches = new Set<string>();

    for (const [ws, state] of clients.entries()) {
      if (ws.readyState !== WebSocket.OPEN) continue;
      if (state.role === 'master') masterOnlineCount += 1;
      else if (state.role === 'branch') {
        branchOnlineCount += 1;
        onlineBranches.add(state.branchLabel);
      } else {
        guestOnlineCount += 1;
      }
      devices.push({
        deviceId: state.deviceId,
        role: state.role,
        branchLabel: state.branchLabel,
        deviceType: state.deviceType,
        browser: state.browser,
        connectedAtMs: state.connectedAtMs,
      });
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
        const rawId = String(data.deviceId || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
        if (rawId) state.deviceId = rawId;
        const dt = String(data.deviceType || '');
        if (dt === 'mobile' || dt === 'tablet' || dt === 'desktop') state.deviceType = dt;
        const br = String(data.browser || '').trim().slice(0, 32);
        if (br) state.browser = br;
        broadcastPresence();
        return;
      }

      if (type === 'chat:logout') {
        state.role = 'guest';
        state.branchKey = null;
        state.branchLabel = 'Login Screen';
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

        const text = String(data.text || '').trim().slice(0, 1000);
        if (!text) return;

        let targetBranchKey = '';
        let targetBranchLabel = '';

        if (state.role === 'branch' && state.branchKey) {
          targetBranchKey = state.branchKey;
          targetBranchLabel = state.branchLabel;
        } else if (state.role === 'master') {
          const requestedKey = normalizeBranchKeyServer(String(data.branchKey || ''));
          const matchedBranch = VALID_BRANCH_NAMES.find(
            (b) => normalizeBranchKeyServer(b) === requestedKey
          );
          if (!matchedBranch) {
            sendJson(ws, { type: 'chat:error', message: 'Invalid target branch selected.' });
            return;
          }
          targetBranchKey = requestedKey;
          targetBranchLabel = matchedBranch;
        }

        const rawId = String(data.id || '').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80);
        const msgId = rawId || `msg_${now}_${Math.random().toString(36).slice(2, 7)}`;

        const existingList = chatStore.messagesByBranch[targetBranchKey] || [];
        if (existingList.some((m) => m.id === msgId)) {
          return; // Idempotent duplicate guard
        }

        const message: RealtimeChatMessage = {
          id: msgId,
          branchKey: targetBranchKey,
          branchLabel: targetBranchLabel,
          senderRole: state.role,
          senderLabel: state.role === 'master' ? 'MASTER' : state.branchLabel,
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
    let changed = false;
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
  }, 25000);

  wss.on('close', () => {
    clearInterval(heartbeatInterval);
  });

  app.get('/api/live-status', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ success: true, ...buildPresenceSnapshot() });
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
