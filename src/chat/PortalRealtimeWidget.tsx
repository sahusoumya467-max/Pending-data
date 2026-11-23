import React, { useEffect, useMemo, useRef, useState, useCallback } from 'react';
import type { User } from 'firebase/auth';
import {
  MessageSquare,
  Send,
  X,
  Users,
  ShieldCheck,
  Building2,
  KeyRound,
  Database,
  LogIn,
  LogOut,
  Smartphone,
  Monitor,
  Tablet,
  Wifi,
  WifiOff,
  Search,
  CheckCircle2,
  ChevronLeft,
} from 'lucide-react';
import {
  isAdminUser,
  normalizeBranchKey,
  persistChatMessageToFirestore,
  signInWithGoogleDb,
  signOutGoogleDb,
  subscribeAuth,
  subscribeFirestoreMessages,
  subscribeFirestoreThreads,
  syncLiveDeviceToFirestore,
  type FirestoreChatMessage,
} from '../firebase/client';

export interface LiveDeviceEntry {
  deviceId: string;
  role: 'guest' | 'branch' | 'master';
  branchLabel: string;
  deviceType: 'mobile' | 'tablet' | 'desktop';
  browser: string;
  connectedAtMs: number;
}

export interface PresenceSnapshot {
  liveDeviceCount: number;
  masterOnlineCount: number;
  branchOnlineCount: number;
  guestOnlineCount: number;
  onlineBranches: string[];
  devices: LiveDeviceEntry[];
}

export interface ThreadSummary {
  branchKey: string;
  branchLabel: string;
  messageCount: number;
  lastMessage: string;
  lastSenderRole: 'master' | 'branch' | null;
  lastMessageAtMs: number;
}

export interface ChatMessageItem {
  id: string;
  branchKey: string;
  branchLabel: string;
  senderRole: 'master' | 'branch';
  senderLabel: string;
  text: string;
  createdAtMs: number;
}

export interface ChatAuthSession {
  role: 'master' | 'branch';
  branchKey: string | null;
  branchLabel: string;
}

function detectClientDevice(): {
  deviceId: string;
  deviceType: 'mobile' | 'tablet' | 'desktop';
  browser: string;
} {
  let deviceId = '';
  try {
    deviceId = sessionStorage.getItem('portal_live_device_id') || '';
    if (!deviceId) {
      deviceId = `dev_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      sessionStorage.setItem('portal_live_device_id', deviceId);
    }
  } catch {
    deviceId = `dev_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  }

  const ua = navigator.userAgent || '';
  const w = window.innerWidth;
  let deviceType: 'mobile' | 'tablet' | 'desktop' = 'desktop';
  if (/iPad|Tablet/i.test(ua) || (w >= 600 && w <= 1024 && /Android/i.test(ua))) {
    deviceType = 'tablet';
  } else if (/Mobi|Android|iPhone|iPod/i.test(ua) || w < 768) {
    deviceType = 'mobile';
  }

  let browser = 'Browser';
  if (/Edg\//i.test(ua)) browser = 'Edge';
  else if (/Chrome\//i.test(ua)) browser = 'Chrome';
  else if (/Safari\//i.test(ua)) browser = 'Safari';
  else if (/Firefox\//i.test(ua)) browser = 'Firefox';

  return { deviceId, deviceType, browser };
}

function formatTime(ms: number): string {
  try {
    return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '--:--';
  }
}

function DeviceTypeIcon({ type, size = 13 }: { type: string; size?: number }) {
  if (type === 'mobile') return <Smartphone size={size} />;
  if (type === 'tablet') return <Tablet size={size} />;
  return <Monitor size={size} />;
}

export class RealtimeErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) return null;
    return this.props.children;
  }
}

export const PortalRealtimeWidget: React.FC = () => {
  const clientDevice = useMemo(() => detectClientDevice(), []);

  const [wsConnected, setWsConnected] = useState(false);
  const [httpConnected, setHttpConnected] = useState(false);
  const isLiveConnected = wsConnected || httpConnected;

  const [presence, setPresence] = useState<PresenceSnapshot>({
    liveDeviceCount: 1,
    masterOnlineCount: 0,
    branchOnlineCount: 0,
    guestOnlineCount: 1,
    onlineBranches: [],
    devices: [],
  });
  const [presenceOpen, setPresenceOpen] = useState(false);

  // Chat state
  const [chatOpen, setChatOpen] = useState(false);
  const [chatSession, setChatSession] = useState<ChatAuthSession | null>(null);
  const [passwordInput, setPasswordInput] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [sendBusy, setSendBusy] = useState(false);
  const [showSwitchAuth, setShowSwitchAuth] = useState(false);

  const [threads, setThreads] = useState<ThreadSummary[]>([]);
  const [selectedBranchKey, setSelectedBranchKey] = useState<string | null>(null);
  const [branchSearch, setBranchSearch] = useState('');
  const [messagesByBranch, setMessagesByBranch] = useState<Record<string, ChatMessageItem[]>>({});
  const [unreadByBranch, setUnreadByBranch] = useState<Record<string, number>>({});
  const [messageInput, setMessageInput] = useState('');
  const [chatError, setChatError] = useState<string | null>(null);

  // Firebase Cloud Database state
  const [fbUser, setFbUser] = useState<User | null>(null);
  const [fbBusy, setFbBusy] = useState(false);
  const [fbStatusError, setFbStatusError] = useState<string | null>(null);

  const wsRef = useRef<WebSocket | null>(null);
  const pendingPasswordRef = useRef<string | null>(null);
  const activePasswordRef = useRef<string | null>(null);
  const chatOpenRef = useRef(chatOpen);
  const selectedBranchRef = useRef(selectedBranchKey);
  const chatSessionRef = useRef<ChatAuthSession | null>(chatSession);
  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const seenMsgIdsRef = useRef<Set<string>>(new Set());
  const prevThreadTimestampsRef = useRef<Record<string, number>>({});

  useEffect(() => {
    chatOpenRef.current = chatOpen;
  }, [chatOpen]);

  useEffect(() => {
    selectedBranchRef.current = selectedBranchKey;
  }, [selectedBranchKey]);

  useEffect(() => {
    chatSessionRef.current = chatSession;
  }, [chatSession]);

  const sendWs = useCallback((payload: Record<string, unknown>) => {
    const ws = wsRef.current;
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
      return true;
    }
    return false;
  }, []);

  const applyPresenceSnapshot = useCallback((snapshot: PresenceSnapshot) => {
    setPresence(snapshot);
    const badge = document.getElementById('topbarLiveDeviceCountValue');
    if (badge) {
      badge.textContent = String(snapshot.liveDeviceCount || 1);
    }
  }, []);

  const mergeMessagesIdempotent = useCallback(
    (branchKey: string, incoming: ChatMessageItem[], markUnreadForNew = false) => {
      if (!incoming || incoming.length === 0) return;

      let newlyArrivedForUnread = 0;
      const myRole = chatSessionRef.current?.role;
      const isViewingThis =
        chatOpenRef.current && selectedBranchRef.current === branchKey;

      incoming.forEach((m) => {
        const wasSeen = seenMsgIdsRef.current.has(m.id);
        seenMsgIdsRef.current.add(m.id);
        if (markUnreadForNew && !wasSeen && !isViewingThis && m.senderRole !== myRole) {
          newlyArrivedForUnread += 1;
        }
      });

      setMessagesByBranch((prev) => {
        const existing = prev[branchKey] || [];
        const byId = new Map<string, ChatMessageItem>();
        existing.forEach((m) => byId.set(m.id, m));
        incoming.forEach((m) => byId.set(m.id, m));
        const sorted = Array.from(byId.values()).sort((a, b) => a.createdAtMs - b.createdAtMs);
        return { ...prev, [branchKey]: sorted };
      });

      if (newlyArrivedForUnread > 0) {
        setUnreadByBranch((prev) => ({
          ...prev,
          [branchKey]: (prev[branchKey] || 0) + newlyArrivedForUnread,
        }));
      }
    },
    []
  );

  const applyThreadsFromServer = useCallback((incomingThreads: ThreadSummary[], trackUnread: boolean) => {
    if (!Array.isArray(incomingThreads)) return;
    if (trackUnread) {
      const updates: Record<string, number> = {};
      incomingThreads.forEach((t) => {
        const prevTs = prevThreadTimestampsRef.current[t.branchKey];
        if (
          prevTs !== undefined &&
          t.lastMessageAtMs > prevTs &&
          t.lastSenderRole === 'branch' &&
          !(chatOpenRef.current && selectedBranchRef.current === t.branchKey)
        ) {
          updates[t.branchKey] = (updates[t.branchKey] || 0) + 1;
        }
        prevThreadTimestampsRef.current[t.branchKey] = t.lastMessageAtMs;
      });
      if (Object.keys(updates).length > 0) {
        setUnreadByBranch((prev) => {
          const next = { ...prev };
          Object.entries(updates).forEach(([k, inc]) => {
            next[k] = (next[k] || 0) + inc;
          });
          return next;
        });
      }
    } else {
      incomingThreads.forEach((t) => {
        prevThreadTimestampsRef.current[t.branchKey] = t.lastMessageAtMs;
      });
    }
    setThreads(incomingThreads);
  }, []);

  const applyAuthPayload = useCallback(
    (data: {
      role: 'master' | 'branch';
      branchKey?: string | null;
      branchLabel: string;
      threads?: ThreadSummary[];
      messages?: ChatMessageItem[];
      snapshot?: PresenceSnapshot;
    }) => {
      const session: ChatAuthSession = {
        role: data.role,
        branchKey: data.branchKey || null,
        branchLabel: data.branchLabel,
      };
      setChatSession(session);
      setAuthError(null);
      setShowSwitchAuth(false);

      if (data.snapshot) {
        applyPresenceSnapshot(data.snapshot);
      }

      if (Array.isArray(data.threads)) {
        applyThreadsFromServer(data.threads, false);
      }

      if (session.role === 'branch' && session.branchKey) {
        setSelectedBranchKey(session.branchKey);
        if (Array.isArray(data.messages)) {
          mergeMessagesIdempotent(session.branchKey, data.messages, false);
        }
      } else if (session.role === 'master') {
        const allThreads = (data.threads || []) as ThreadSummary[];
        const isMobileViewport = window.innerWidth <= 680;
        setSelectedBranchKey((prev) => {
          if (prev) return prev;
          // On mobile, show the Branch Inbox list first so Master can tap any branch easily
          if (isMobileViewport) return null;
          const withHistory = allThreads.find((t) => t.messageCount > 0);
          return withHistory ? withHistory.branchKey : allThreads[0]?.branchKey || null;
        });
      }
    },
    [applyPresenceSnapshot, applyThreadsFromServer, mergeMessagesIdempotent]
  );

  // Authenticate over HTTP REST (guaranteed to work even when WebSocket is blocked) + notify WS
  const authenticateSession = useCallback(
    async (password: string, fromManual = false): Promise<boolean> => {
      const trimmed = String(password || '').trim();
      if (!trimmed) return false;

      if (fromManual) setAuthBusy(true);
      activePasswordRef.current = trimmed;
      pendingPasswordRef.current = trimmed;

      // Also notify WebSocket immediately if open
      sendWs({ type: 'chat:auth', password: trimmed });

      try {
        const res = await fetch('/api/chat/auth', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            password: trimmed,
            deviceId: clientDevice.deviceId,
            deviceType: clientDevice.deviceType,
            browser: clientDevice.browser,
          }),
        });
        const data = await res.json();
        setHttpConnected(true);
        if (!res.ok || !data.success) {
          if (fromManual) {
            setAuthError(String(data.error || 'Invalid Branch Password or Master Password.'));
          }
          return false;
        }
        applyAuthPayload(data);
        return true;
      } catch {
        setHttpConnected(false);
        if (fromManual && !wsRef.current) {
          setAuthError('Unable to reach live server. Please check your internet connection.');
        }
        return false;
      } finally {
        if (fromManual) setAuthBusy(false);
      }
    },
    [applyAuthPayload, clientDevice, sendWs]
  );

  // Hybrid HTTP sync (presence + messages + threads) so mobile/proxy devices stay live without WS
  const syncFromServer = useCallback(
    async (overrideBranchKey?: string | null) => {
      const pass = activePasswordRef.current;
      try {
        if (pass) {
          const branchKeyToFetch =
            overrideBranchKey !== undefined ? overrideBranchKey : selectedBranchRef.current;
          const res = await fetch('/api/chat/sync', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              password: pass,
              branchKey: branchKeyToFetch || undefined,
              deviceId: clientDevice.deviceId,
              deviceType: clientDevice.deviceType,
              browser: clientDevice.browser,
            }),
          });
          if (!res.ok) return;
          const data = await res.json();
          if (!data.success) return;
          setHttpConnected(true);

          if (data.snapshot) {
            applyPresenceSnapshot(data.snapshot as PresenceSnapshot);
          }

          if (!chatSessionRef.current) {
            applyAuthPayload(data);
            return;
          }

          if (Array.isArray(data.threads)) {
            applyThreadsFromServer(data.threads as ThreadSummary[], true);
          }

          const targetKey = data.role === 'branch' ? data.branchKey : branchKeyToFetch;
          if (targetKey && Array.isArray(data.messages)) {
            mergeMessagesIdempotent(targetKey, data.messages as ChatMessageItem[], true);
          }
        } else {
          const res = await fetch('/api/presence/ping', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              deviceId: clientDevice.deviceId,
              deviceType: clientDevice.deviceType,
              browser: clientDevice.browser,
            }),
          });
          if (!res.ok) return;
          const data = await res.json();
          if (data.success && data.snapshot) {
            setHttpConnected(true);
            applyPresenceSnapshot(data.snapshot as PresenceSnapshot);
          }
        }
      } catch {
        setHttpConnected(false);
      }
    },
    [
      applyAuthPayload,
      applyPresenceSnapshot,
      applyThreadsFromServer,
      clientDevice,
      mergeMessagesIdempotent,
    ]
  );

  // Connect WebSocket for instant push updates (with automatic HTTP fallback underneath)
  useEffect(() => {
    let closedByCleanup = false;
    let reconnectTimer: number | null = null;

    const connect = () => {
      if (closedByCleanup) return;
      try {
        const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${proto}//${window.location.host}/ws/live`;
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.addEventListener('open', () => {
          setWsConnected(true);
          ws.send(
            JSON.stringify({
              type: 'presence:hello',
              deviceId: clientDevice.deviceId,
              deviceType: clientDevice.deviceType,
              browser: clientDevice.browser,
            })
          );
          const autoPass = activePasswordRef.current || pendingPasswordRef.current;
          if (autoPass) {
            ws.send(JSON.stringify({ type: 'chat:auth', password: autoPass }));
          }
        });

        ws.addEventListener('message', (event) => {
          try {
            const data = JSON.parse(String(event.data));
            if (data.type === 'presence:update' && data.snapshot) {
              applyPresenceSnapshot(data.snapshot as PresenceSnapshot);
            } else if (data.type === 'chat:auth:ok') {
              applyAuthPayload(data);
            } else if (data.type === 'chat:auth:error') {
              setAuthError(String(data.message || 'Invalid branch or master password.'));
            } else if (data.type === 'chat:history' && data.branchKey) {
              mergeMessagesIdempotent(data.branchKey, data.messages || [], false);
            } else if (data.type === 'chat:message' && data.message) {
              const msg = data.message as ChatMessageItem;
              const alreadySeen = seenMsgIdsRef.current.has(msg.id);
              mergeMessagesIdempotent(msg.branchKey, [msg], true);
              prevThreadTimestampsRef.current[msg.branchKey] = Math.max(
                prevThreadTimestampsRef.current[msg.branchKey] || 0,
                msg.createdAtMs
              );
              if (!alreadySeen) {
                setThreads((prev) =>
                  prev.map((t) =>
                    t.branchKey === msg.branchKey
                      ? {
                          ...t,
                          messageCount: t.messageCount + 1,
                          lastMessage: msg.text,
                          lastSenderRole: msg.senderRole,
                          lastMessageAtMs: msg.createdAtMs,
                        }
                      : t
                  )
                );
              }
            } else if (data.type === 'chat:error') {
              setChatError(String(data.message || 'Unable to send message.'));
            }
          } catch {
            // ignore malformed messages
          }
        });

        ws.addEventListener('close', () => {
          setWsConnected(false);
          if (!closedByCleanup) {
            reconnectTimer = window.setTimeout(connect, 2800);
          }
        });

        ws.addEventListener('error', () => {
          setWsConnected(false);
        });
      } catch {
        setWsConnected(false);
      }
    };

    connect();

    return () => {
      closedByCleanup = true;
      if (reconnectTimer !== null) window.clearTimeout(reconnectTimer);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [applyAuthPayload, applyPresenceSnapshot, clientDevice, mergeMessagesIdempotent]);

  // Initial startup pickup (eliminates mobile login race condition) + leave beacon + visibility resume
  useEffect(() => {
    const existingCred = (window as unknown as { __PORTAL_ACTIVE_CHAT_CREDENTIAL__?: string | null })
      .__PORTAL_ACTIVE_CHAT_CREDENTIAL__;
    if (typeof existingCred === 'string' && existingCred.trim()) {
      void authenticateSession(existingCred, false);
    } else {
      void syncFromServer();
    }

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncFromServer();
      }
    };

    const sendLeaveBeacon = () => {
      try {
        const payload = JSON.stringify({ deviceId: clientDevice.deviceId });
        if (navigator.sendBeacon) {
          navigator.sendBeacon('/api/presence/leave', payload);
        }
      } catch {
        // ignore beacon errors on unload
      }
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', sendLeaveBeacon);
    window.addEventListener('beforeunload', sendLeaveBeacon);

    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', sendLeaveBeacon);
      window.removeEventListener('beforeunload', sendLeaveBeacon);
    };
  }, [authenticateSession, clientDevice.deviceId, syncFromServer]);

  // Hybrid polling fallback: 2.5s when WebSocket is down, 10s safety-net heartbeat when WS is up
  useEffect(() => {
    const intervalMs = wsConnected ? 10000 : 2500;
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      void syncFromServer();
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [wsConnected, syncFromServer]);

  // Listen to portal login / logout / open-chat events from index.html
  useEffect(() => {
    const onPortalLogin = (e: Event) => {
      const detail = (e as CustomEvent<{ password?: string }>).detail;
      if (detail?.password) {
        void authenticateSession(detail.password, false);
      }
    };
    const onPortalLogout = () => {
      activePasswordRef.current = null;
      pendingPasswordRef.current = null;
      setChatSession(null);
      setSelectedBranchKey(null);
      sendWs({ type: 'chat:logout' });
      void fetch('/api/presence/ping', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          deviceId: clientDevice.deviceId,
          deviceType: clientDevice.deviceType,
          browser: clientDevice.browser,
          logout: true,
        }),
      }).catch(() => {});
    };
    const onOpenChat = () => {
      setChatOpen(true);
      void syncFromServer();
    };
    const onTogglePresence = () => {
      setPresenceOpen((v) => !v);
      void syncFromServer();
    };

    window.addEventListener('portal-auth-login', onPortalLogin);
    window.addEventListener('portal-auth-logout', onPortalLogout);
    window.addEventListener('portal-open-chat', onOpenChat);
    window.addEventListener('portal-toggle-live-devices', onTogglePresence);

    return () => {
      window.removeEventListener('portal-auth-login', onPortalLogin);
      window.removeEventListener('portal-auth-logout', onPortalLogout);
      window.removeEventListener('portal-open-chat', onOpenChat);
      window.removeEventListener('portal-toggle-live-devices', onTogglePresence);
    };
  }, [authenticateSession, clientDevice, sendWs, syncFromServer]);

  // Request history whenever Master switches selected branch (both WS and HTTP)
  useEffect(() => {
    if (!selectedBranchKey || !chatSession) return;
    sendWs({ type: 'chat:history:get', branchKey: selectedBranchKey });
    void syncFromServer(selectedBranchKey);
    setUnreadByBranch((prev) => {
      if (!prev[selectedBranchKey]) return prev;
      const next = { ...prev };
      delete next[selectedBranchKey];
      return next;
    });
  }, [selectedBranchKey, chatSession, sendWs, syncFromServer]);

  // Clear unread for currently viewed branch when opening chat
  useEffect(() => {
    if (chatOpen && selectedBranchKey) {
      setUnreadByBranch((prev) => {
        if (!prev[selectedBranchKey]) return prev;
        const next = { ...prev };
        delete next[selectedBranchKey];
        return next;
      });
    }
  }, [chatOpen, selectedBranchKey]);

  // Auto-scroll chat to bottom
  const activeMessages = useMemo(
    () => (selectedBranchKey ? messagesByBranch[selectedBranchKey] || [] : []),
    [messagesByBranch, selectedBranchKey]
  );

  useEffect(() => {
    if (chatOpen) {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [activeMessages.length, chatOpen, selectedBranchKey]);

  // Firebase Auth & Firestore Cloud Sync
  useEffect(() => subscribeAuth(setFbUser), []);

  // Heartbeat live device to Firebase Firestore when Google signed in
  useEffect(() => {
    if (!fbUser || !fbUser.emailVerified) return;

    const pushPresence = (status: 'online' | 'offline') => {
      void syncLiveDeviceToFirestore({
        deviceId: clientDevice.deviceId,
        role: chatSession ? chatSession.role : 'guest',
        branchLabel: chatSession ? chatSession.branchLabel : 'Login Screen',
        deviceType: clientDevice.deviceType,
        browser: clientDevice.browser,
        status,
      }).catch(() => {
        // Logged by handleFirestoreError
      });
    };

    pushPresence('online');
    const timer = window.setInterval(() => pushPresence('online'), 45000);
    const onUnload = () => pushPresence('offline');
    window.addEventListener('beforeunload', onUnload);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener('beforeunload', onUnload);
    };
  }, [fbUser, chatSession, clientDevice]);

  // Sync Firestore threads & messages into local state when signed in
  useEffect(() => {
    if (!fbUser || !fbUser.emailVerified) return;
    const unsubThreads = subscribeFirestoreThreads(
      fbUser,
      (fsThreads) => {
        setThreads((prev) => {
          if (prev.length === 0) return prev;
          const byKey = new Map(fsThreads.map((t) => [t.branchKey, t]));
          return prev.map((t) => {
            const cloud = byKey.get(t.branchKey);
            if (!cloud || cloud.updatedAtMs <= t.lastMessageAtMs) return t;
            return {
              ...t,
              lastMessage: cloud.lastMessage,
              lastSenderRole: cloud.lastSenderRole,
              lastMessageAtMs: cloud.updatedAtMs,
            };
          });
        });
      },
      (err) => setFbStatusError(err)
    );
    return () => unsubThreads();
  }, [fbUser]);

  useEffect(() => {
    if (!fbUser || !fbUser.emailVerified || !selectedBranchKey) return;
    const unsubMsgs = subscribeFirestoreMessages(
      fbUser,
      selectedBranchKey,
      (fsMsgs: FirestoreChatMessage[]) => {
        mergeMessagesIdempotent(
          selectedBranchKey,
          fsMsgs.map((m) => ({
            id: m.id,
            branchKey: m.branchKey,
            branchLabel: m.branchLabel,
            senderRole: m.senderRole,
            senderLabel: m.senderLabel,
            text: m.text,
            createdAtMs: m.createdAtMs,
          })),
          true
        );
      },
      (err) => setFbStatusError(err)
    );
    return () => unsubMsgs();
  }, [fbUser, selectedBranchKey, mergeMessagesIdempotent]);

  const totalUnread = useMemo(
    () => Object.values(unreadByBranch).reduce((sum, n) => sum + n, 0),
    [unreadByBranch]
  );

  // Reflect unread badge onto topbar chat button if present
  useEffect(() => {
    const el = document.getElementById('topbarChatUnreadBadge');
    if (el) {
      el.textContent = totalUnread > 0 ? String(totalUnread) : '';
      el.style.display = totalUnread > 0 ? 'inline-flex' : 'none';
    }
  }, [totalUnread]);

  const handleManualPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = passwordInput.trim();
    if (!trimmed) {
      setAuthError('Enter your Branch Password or Master Password.');
      return;
    }
    setAuthError(null);
    const ok = await authenticateSession(trimmed, true);
    if (ok) {
      setPasswordInput('');
    }
  };

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    setChatError(null);
    const trimmed = messageInput.trim();
    if (!trimmed || !chatSession || sendBusy) return;
    const targetBranchKey =
      chatSession.role === 'branch' ? chatSession.branchKey : selectedBranchKey;
    if (!targetBranchKey) {
      setChatError('Please select a branch conversation first.');
      return;
    }

    const msgId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const branchLabel =
      threads.find((t) => t.branchKey === targetBranchKey)?.branchLabel ||
      chatSession.branchLabel ||
      targetBranchKey;

    setSendBusy(true);
    let delivered = false;

    // Send over HTTP REST first so delivery works 100% even when WebSocket is blocked;
    // the server automatically pushes the message over WebSocket to all connected peers too.
    if (activePasswordRef.current) {
      try {
        const res = await fetch('/api/chat/send', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            password: activePasswordRef.current,
            branchKey: targetBranchKey,
            text: trimmed,
            id: msgId,
            deviceId: clientDevice.deviceId,
            deviceType: clientDevice.deviceType,
            browser: clientDevice.browser,
          }),
        });
        const data = await res.json();
        if (res.ok && data.success && data.message) {
          delivered = true;
          setHttpConnected(true);
          const confirmed = data.message as ChatMessageItem;
          mergeMessagesIdempotent(confirmed.branchKey, [confirmed], false);
          prevThreadTimestampsRef.current[confirmed.branchKey] = Math.max(
            prevThreadTimestampsRef.current[confirmed.branchKey] || 0,
            confirmed.createdAtMs
          );
          setThreads((prev) =>
            prev.map((t) =>
              t.branchKey === confirmed.branchKey
                ? {
                    ...t,
                    messageCount: t.messageCount + 1,
                    lastMessage: confirmed.text,
                    lastSenderRole: confirmed.senderRole,
                    lastMessageAtMs: confirmed.createdAtMs,
                  }
                : t
            )
          );
        } else if (data.error) {
          setChatError(String(data.error));
          setSendBusy(false);
          return;
        }
      } catch {
        setHttpConnected(false);
      }
    }

    // Fallback to direct WebSocket send if HTTP failed transiently
    if (!delivered) {
      delivered = sendWs({
        type: 'chat:send',
        id: msgId,
        branchKey: targetBranchKey,
        text: trimmed,
      });
    }

    setSendBusy(false);

    if (!delivered) {
      setChatError('Unable to reach live server. Please check connection and retry.');
      return;
    }

    setMessageInput('');

    // Mirror to Firebase Firestore Cloud Database if Google-authenticated
    if (fbUser && fbUser.emailVerified) {
      void persistChatMessageToFirestore({
        id: msgId,
        branchKey: normalizeBranchKey(targetBranchKey),
        branchLabel,
        senderRole: chatSession.role,
        senderLabel: chatSession.role === 'master' ? 'MASTER' : chatSession.branchLabel,
        text: trimmed,
      }).catch((err) => {
        setFbStatusError(err instanceof Error ? err.message : 'Cloud sync issue');
      });
    }
  };

  const handleConnectFirebaseDb = async () => {
    setFbBusy(true);
    setFbStatusError(null);
    try {
      await signInWithGoogleDb();
    } catch (err) {
      setFbStatusError(err instanceof Error ? err.message : 'Google Sign-In canceled.');
    } finally {
      setFbBusy(false);
    }
  };

  const handleDisconnectFirebaseDb = async () => {
    setFbBusy(true);
    try {
      await signOutGoogleDb();
    } finally {
      setFbBusy(false);
    }
  };

  const onlineBranchSet = useMemo(
    () => new Set(presence.onlineBranches.map((b) => normalizeBranchKey(b))),
    [presence.onlineBranches]
  );

  const sortedFilteredThreads = useMemo(() => {
    const q = branchSearch.trim().toLowerCase();
    return [...threads]
      .filter((t) => !q || t.branchLabel.toLowerCase().includes(q))
      .sort((a, b) => {
        const aUnread = unreadByBranch[a.branchKey] || 0;
        const bUnread = unreadByBranch[b.branchKey] || 0;
        if (aUnread !== bUnread) return bUnread - aUnread;
        const aOnline = onlineBranchSet.has(a.branchKey) ? 1 : 0;
        const bOnline = onlineBranchSet.has(b.branchKey) ? 1 : 0;
        if (aOnline !== bOnline) return bOnline - aOnline;
        if (a.lastMessageAtMs !== b.lastMessageAtMs) return b.lastMessageAtMs - a.lastMessageAtMs;
        return a.branchLabel.localeCompare(b.branchLabel);
      });
  }, [threads, branchSearch, unreadByBranch, onlineBranchSet]);

  const selectedThread = useMemo(
    () => threads.find((t) => t.branchKey === selectedBranchKey) || null,
    [threads, selectedBranchKey]
  );

  return (
    <RealtimeErrorBoundary>
      <style>{`
        .prt-root {
          font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
        }
        .prt-presence-pill {
          position: fixed;
          bottom: 18px;
          left: 18px;
          z-index: 145000;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 9px 14px;
          border-radius: 999px;
          border: 1px solid rgba(16, 185, 129, 0.45);
          background: rgba(15, 29, 27, 0.92);
          color: #ecfdf5;
          font-size: 0.78rem;
          font-weight: 800;
          cursor: pointer;
          box-shadow: 0 10px 26px rgba(0, 0, 0, 0.28);
          backdrop-filter: blur(8px);
          transition: transform 0.16s ease, box-shadow 0.16s ease;
        }
        .prt-presence-pill:hover {
          transform: translateY(-2px);
          box-shadow: 0 14px 32px rgba(5, 150, 105, 0.32);
        }
        .prt-pulse-dot {
          width: 9px;
          height: 9px;
          border-radius: 50%;
          background: #10b981;
          box-shadow: 0 0 0 4px rgba(16, 185, 129, 0.28);
          flex-shrink: 0;
        }
        .prt-presence-popover {
          position: fixed;
          bottom: 66px;
          left: 18px;
          z-index: 146000;
          width: 315px;
          max-width: calc(100vw - 36px);
          background: #ffffff;
          color: #0f172a;
          border-radius: 16px;
          border: 1px solid #d7e4df;
          box-shadow: 0 18px 46px rgba(0, 0, 0, 0.26);
          overflow: hidden;
        }
        .prt-chat-fab {
          position: fixed;
          bottom: 18px;
          right: 18px;
          z-index: 145000;
          display: inline-flex;
          align-items: center;
          gap: 8px;
          padding: 11px 16px;
          border-radius: 999px;
          border: none;
          background: linear-gradient(135deg, #0f766e, #059669);
          color: #ffffff;
          font-size: 0.82rem;
          font-weight: 800;
          cursor: pointer;
          box-shadow: 0 12px 28px rgba(15, 118, 110, 0.38);
          transition: transform 0.16s ease;
        }
        .prt-chat-fab:hover {
          transform: translateY(-2px);
        }
        .prt-chat-drawer {
          position: fixed;
          bottom: 74px;
          right: 18px;
          z-index: 150000;
          width: 720px;
          max-width: calc(100vw - 24px);
          height: 540px;
          max-height: calc(100vh - 104px);
          background: #ffffff;
          color: #0f172a;
          border-radius: 18px;
          border: 1px solid #d7e4df;
          box-shadow: 0 24px 64px rgba(0, 0, 0, 0.34);
          display: flex;
          flex-direction: column;
          overflow: hidden;
        }
        .prt-chat-drawer.branch-compact {
          width: 410px;
        }
        .prt-master-grid {
          flex: 1;
          min-height: 0;
          display: grid;
          grid-template-columns: 235px minmax(0, 1fr);
        }
        @media (max-width: 680px) {
          .prt-presence-pill {
            bottom: 12px;
            left: 12px;
            padding: 8px 12px;
            font-size: 0.72rem;
          }
          .prt-chat-fab {
            bottom: 12px;
            right: 12px;
            padding: 9px 13px;
            font-size: 0.76rem;
          }
          .prt-chat-drawer,
          .prt-chat-drawer.branch-compact {
            right: 8px;
            left: 8px;
            bottom: 60px;
            width: auto;
            max-width: none;
            height: 76vh;
          }
          .prt-master-grid {
            grid-template-columns: 1fr;
          }
          .prt-master-sidebar.hide-on-mobile {
            display: none;
          }
          .prt-master-convo.hide-on-mobile {
            display: none;
          }
        }
      `}</style>

      <div className="prt-root">
        {/* LIVE OPEN DEVICES FLOATING COUNTER */}
        <button
          type="button"
          className="prt-presence-pill"
          onClick={() => setPresenceOpen((v) => !v)}
          title="Live devices currently viewing this link"
        >
          <span
            className="prt-pulse-dot"
            style={{ background: isLiveConnected ? '#10b981' : '#f59e0b' }}
          />
          <Users size={14} />
          <span>
            Live Open: <strong>{presence.liveDeviceCount}</strong>{' '}
            {presence.liveDeviceCount === 1 ? 'Device' : 'Devices'}
          </span>
        </button>

        {/* LIVE OPEN DEVICES BREAKDOWN POPOVER */}
        {presenceOpen && (
          <div className="prt-presence-popover" role="dialog" aria-label="Live open devices">
            <div
              style={{
                padding: '12px 14px',
                background: 'linear-gradient(135deg, #0f766e, #065f46)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div>
                <div style={{ fontSize: '0.86rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Users size={15} />
                  <span>Live Link Open Right Now</span>
                </div>
                <div style={{ fontSize: '0.7rem', opacity: 0.88 }}>
                  Real-time connected devices ({presence.liveDeviceCount} active)
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPresenceOpen(false)}
                style={{
                  border: 'none',
                  background: 'rgba(255,255,255,0.16)',
                  color: '#ffffff',
                  width: '28px',
                  height: '28px',
                  borderRadius: '8px',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <X size={15} />
              </button>
            </div>

            <div style={{ padding: '12px' }}>
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(3, 1fr)',
                  gap: '8px',
                  marginBottom: '12px',
                }}
              >
                <div style={{ background: '#ecfdf5', border: '1px solid #a7f3d0', borderRadius: '10px', padding: '8px', textAlign: 'center' }}>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#065f46' }}>{presence.masterOnlineCount}</div>
                  <div style={{ fontSize: '0.67rem', fontWeight: 700, color: '#047857' }}>Master</div>
                </div>
                <div style={{ background: '#f0fdfa', border: '1px solid #99f6e4', borderRadius: '10px', padding: '8px', textAlign: 'center' }}>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0f766e' }}>{presence.branchOnlineCount}</div>
                  <div style={{ fontSize: '0.67rem', fontWeight: 700, color: '#0f766e' }}>Branches</div>
                </div>
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '8px', textAlign: 'center' }}>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#334155' }}>{presence.guestOnlineCount}</div>
                  <div style={{ fontSize: '0.67rem', fontWeight: 700, color: '#64748b' }}>On Login</div>
                </div>
              </div>

              <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#475569', marginBottom: '6px', textTransform: 'uppercase' }}>
                Connected Devices ({presence.devices.length})
              </div>
              <div style={{ maxHeight: '190px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {presence.devices.map((d) => (
                  <div
                    key={d.deviceId}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                      padding: '7px 9px',
                      borderRadius: '9px',
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      fontSize: '0.74rem',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '7px', minWidth: 0 }}>
                      <span
                        style={{
                          width: '7px',
                          height: '7px',
                          borderRadius: '50%',
                          background: d.role === 'master' ? '#059669' : d.role === 'branch' ? '#0284c7' : '#94a3b8',
                          flexShrink: 0,
                        }}
                      />
                      <DeviceTypeIcon type={d.deviceType} size={13} />
                      <span style={{ fontWeight: 700, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {d.branchLabel}
                      </span>
                    </div>
                    <span style={{ fontSize: '0.68rem', color: '#64748b', flexShrink: 0 }}>
                      {d.browser} · {formatTime(d.connectedAtMs)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* FLOATING CHAT BUTTON */}
        <button
          type="button"
          className="prt-chat-fab"
          onClick={() => setChatOpen((v) => !v)}
          aria-label="Open Branch and Master Live Chat"
        >
          <MessageSquare size={16} />
          <span>{chatSession ? (chatSession.role === 'master' ? 'Master Chat' : `${chatSession.branchLabel} Chat`) : 'Branch ↔ Master Chat'}</span>
          {totalUnread > 0 && (
            <span
              style={{
                background: '#ef4444',
                color: '#ffffff',
                fontSize: '0.7rem',
                fontWeight: 800,
                padding: '1px 7px',
                borderRadius: '999px',
              }}
            >
              {totalUnread}
            </span>
          )}
        </button>

        {/* REAL-TIME BRANCH <-> MASTER CHAT DRAWER */}
        {chatOpen && (
          <div
            className={`prt-chat-drawer ${chatSession?.role === 'master' ? '' : 'branch-compact'}`}
            role="dialog"
            aria-label="Branch and Master Live Chat Box"
          >
            {/* Header */}
            <div
              style={{
                padding: '12px 14px',
                background: 'linear-gradient(135deg, #0f766e, #065f46)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
                flexShrink: 0,
              }}
            >
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.92rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '7px' }}>
                  <MessageSquare size={16} />
                  <span>Branch ↔ Master Live Chat</span>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      fontSize: '0.66rem',
                      padding: '2px 7px',
                      borderRadius: '999px',
                      background: isLiveConnected ? 'rgba(16,185,129,0.28)' : 'rgba(245,158,11,0.3)',
                    }}
                  >
                    {isLiveConnected ? <Wifi size={11} /> : <WifiOff size={11} />}
                    {presence.liveDeviceCount} Live
                  </span>
                </div>
                <div style={{ fontSize: '0.71rem', opacity: 0.9, marginTop: '2px' }}>
                  {chatSession
                    ? chatSession.role === 'master'
                      ? 'Authenticated as MASTER · Select any branch to chat'
                      : `Authenticated as ${chatSession.branchLabel} Branch · Direct line to MASTER`
                    : 'Enter Branch Password or Master Password to start chatting'}
                </div>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
                {chatSession && (
                  <button
                    type="button"
                    onClick={() => setShowSwitchAuth((v) => !v)}
                    title="Switch Branch / Master Password"
                    style={{
                      border: '1px solid rgba(255,255,255,0.28)',
                      background: 'rgba(255,255,255,0.14)',
                      color: '#ffffff',
                      padding: '5px 9px',
                      borderRadius: '8px',
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                  >
                    <KeyRound size={12} />
                    <span>Switch</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setChatOpen(false)}
                  aria-label="Close chat box"
                  style={{
                    border: 'none',
                    background: 'rgba(255,255,255,0.16)',
                    color: '#ffffff',
                    width: '30px',
                    height: '30px',
                    borderRadius: '8px',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  <X size={16} />
                </button>
              </div>
            </div>

            {/* Firebase Cloud Database Sync Bar */}
            <div
              style={{
                padding: '7px 14px',
                background: fbUser ? '#ecfdf5' : '#f8fafc',
                borderBottom: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
                flexWrap: 'wrap',
                fontSize: '0.72rem',
                flexShrink: 0,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: 700, color: fbUser ? '#065f46' : '#475569' }}>
                <Database size={13} color={fbUser ? '#059669' : '#0f766e'} />
                {fbUser ? (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                    <CheckCircle2 size={13} />
                    Firebase Cloud DB Connected ({isAdminUser(fbUser) ? 'Admin' : fbUser.email})
                  </span>
                ) : (
                  <span>Live Server Active · Connect Google to sync Firebase Cloud DB</span>
                )}
              </div>
              {fbUser ? (
                <button
                  type="button"
                  onClick={handleDisconnectFirebaseDb}
                  disabled={fbBusy}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '4px 9px',
                    borderRadius: '7px',
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    color: '#334155',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <LogOut size={12} />
                  Disconnect
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleConnectFirebaseDb}
                  disabled={fbBusy}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '4px 10px',
                    borderRadius: '7px',
                    border: 'none',
                    background: '#0f766e',
                    color: '#ffffff',
                    fontSize: '0.7rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <LogIn size={12} />
                  {fbBusy ? 'Connecting...' : 'Sync Firebase DB'}
                </button>
              )}
            </div>

            {fbStatusError && (
              <div style={{ padding: '6px 14px', background: '#fef2f2', color: '#991b1b', fontSize: '0.71rem', fontWeight: 600 }}>
                {fbStatusError}
              </div>
            )}

            {/* Password Auth Gate (shown if not yet logged in or user clicked Switch) */}
            {(!chatSession || showSwitchAuth) ? (
              <form
                onSubmit={handleManualPasswordSubmit}
                style={{
                  flex: 1,
                  padding: '24px 20px',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'center',
                  gap: '12px',
                  background: '#fbfdfc',
                }}
              >
                <div style={{ textAlign: 'center', marginBottom: '4px' }}>
                  <div
                    style={{
                      width: '48px',
                      height: '48px',
                      borderRadius: '14px',
                      background: '#e6f4f1',
                      color: '#0f766e',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      marginBottom: '10px',
                    }}
                  >
                    <KeyRound size={22} />
                  </div>
                  <h4 style={{ margin: '0 0 4px', fontSize: '0.98rem', fontWeight: 800, color: '#0f172a' }}>
                    Unlock Branch ↔ Master Chat
                  </h4>
                  <p style={{ margin: 0, fontSize: '0.77rem', color: '#64748b', lineHeight: 1.45 }}>
                    Enter any <strong>Branch Password</strong> (e.g., Aska, Odagaon, Nayagarh) to chat with Master, or enter the <strong>Master Password</strong> to reply to all branches.
                  </p>
                </div>

                <input
                  type="password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Enter Branch Password or Master Password..."
                  autoFocus
                  style={{
                    width: '100%',
                    padding: '11px 13px',
                    borderRadius: '10px',
                    border: '1.5px solid #cbd5e1',
                    fontSize: '0.84rem',
                    outline: 'none',
                    boxSizing: 'border-box',
                  }}
                />

                {authError && (
                  <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#dc2626' }}>
                    {authError}
                  </div>
                )}

                <div style={{ display: 'flex', gap: '8px' }}>
                  {showSwitchAuth && chatSession && (
                    <button
                      type="button"
                      onClick={() => {
                        setShowSwitchAuth(false);
                        setAuthError(null);
                      }}
                      style={{
                        flex: 1,
                        padding: '10px',
                        borderRadius: '10px',
                        border: '1px solid #cbd5e1',
                        background: '#ffffff',
                        color: '#334155',
                        fontWeight: 700,
                        fontSize: '0.82rem',
                        cursor: 'pointer',
                      }}
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    type="submit"
                    disabled={authBusy}
                    style={{
                      flex: 2,
                      padding: '10px 16px',
                      borderRadius: '10px',
                      border: 'none',
                      background: 'linear-gradient(135deg, #0f766e, #059669)',
                      color: '#ffffff',
                      fontWeight: 800,
                      fontSize: '0.84rem',
                      cursor: authBusy ? 'wait' : 'pointer',
                      opacity: authBusy ? 0.72 : 1,
                    }}
                  >
                    {authBusy ? 'Connecting...' : 'Connect to Live Chat'}
                  </button>
                </div>
              </form>
            ) : chatSession.role === 'master' ? (
              /* MASTER VIEW: BRANCH INBOX + CONVERSATION */
              <div className="prt-master-grid">
                {/* Left Branch Sidebar */}
                <div
                  className={`prt-master-sidebar ${selectedBranchKey ? 'hide-on-mobile' : ''}`}
                  style={{
                    borderRight: '1px solid #e2e8f0',
                    background: '#f8fafc',
                    display: 'flex',
                    flexDirection: 'column',
                    minHeight: 0,
                  }}
                >
                  <div style={{ padding: '9px', borderBottom: '1px solid #e2e8f0' }}>
                    <div style={{ position: 'relative' }}>
                      <Search
                        size={13}
                        color="#64748b"
                        style={{ position: 'absolute', left: '9px', top: '50%', transform: 'translateY(-50%)' }}
                      />
                      <input
                        type="text"
                        value={branchSearch}
                        onChange={(e) => setBranchSearch(e.target.value)}
                        placeholder="Search branch..."
                        style={{
                          width: '100%',
                          padding: '7px 8px 7px 28px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          fontSize: '0.76rem',
                          boxSizing: 'border-box',
                        }}
                      />
                    </div>
                  </div>
                  <div style={{ flex: 1, overflowY: 'auto', padding: '6px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    {sortedFilteredThreads.map((t) => {
                      const isOnline = onlineBranchSet.has(t.branchKey);
                      const isActive = selectedBranchKey === t.branchKey;
                      const unread = unreadByBranch[t.branchKey] || 0;
                      return (
                        <button
                          key={t.branchKey}
                          type="button"
                          onClick={() => setSelectedBranchKey(t.branchKey)}
                          style={{
                            width: '100%',
                            textAlign: 'left',
                            padding: '8px 10px',
                            borderRadius: '10px',
                            border: isActive ? '1.5px solid #0f766e' : '1px solid transparent',
                            background: isActive ? '#e6f4f1' : '#ffffff',
                            cursor: 'pointer',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '2px',
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '0.78rem', fontWeight: 800, color: '#0f172a' }}>
                              <span
                                style={{
                                  width: '7px',
                                  height: '7px',
                                  borderRadius: '50%',
                                  background: isOnline ? '#10b981' : '#cbd5e1',
                                }}
                              />
                              {t.branchLabel}
                            </span>
                            {unread > 0 && (
                              <span style={{ background: '#ef4444', color: '#fff', fontSize: '0.65rem', fontWeight: 800, padding: '1px 6px', borderRadius: '999px' }}>
                                {unread}
                              </span>
                            )}
                          </div>
                          <div style={{ fontSize: '0.7rem', color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {t.lastMessage ? t.lastMessage : isOnline ? 'Online now' : 'No messages yet'}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Right Conversation Pane */}
                <div
                  className={`prt-master-convo ${!selectedBranchKey ? 'hide-on-mobile' : ''}`}
                  style={{ display: 'flex', flexDirection: 'column', minHeight: 0, background: '#ffffff' }}
                >
                  <div
                    style={{
                      padding: '9px 12px',
                      borderBottom: '1px solid #e2e8f0',
                      background: '#fbfdfc',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '7px' }}>
                      <button
                        type="button"
                        onClick={() => setSelectedBranchKey(null)}
                        title="Back to branches"
                        style={{
                          border: '1px solid #cbd5e1',
                          background: '#ffffff',
                          borderRadius: '7px',
                          padding: '3px 6px',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                        }}
                      >
                        <ChevronLeft size={14} />
                      </button>
                      <Building2 size={15} color="#0f766e" />
                      <strong style={{ fontSize: '0.84rem' }}>
                        {selectedThread ? `${selectedThread.branchLabel} Branch` : 'Select a Branch'}
                      </strong>
                    </div>
                    {selectedThread && (
                      <span
                        style={{
                          fontSize: '0.69rem',
                          fontWeight: 700,
                          color: onlineBranchSet.has(selectedThread.branchKey) ? '#059669' : '#64748b',
                        }}
                      >
                        {onlineBranchSet.has(selectedThread.branchKey) ? '● Branch Online' : '○ Branch Offline'}
                      </span>
                    )}
                  </div>

                  <div style={{ flex: 1, overflowY: 'auto', padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px', background: '#f8faf9' }}>
                    {activeMessages.length === 0 ? (
                      <div style={{ margin: 'auto', textAlign: 'center', color: '#64748b', fontSize: '0.78rem', padding: '18px' }}>
                        No messages with {selectedThread?.branchLabel || 'this branch'} yet. Send a message below to start chatting.
                      </div>
                    ) : (
                      activeMessages.map((m) => {
                        const mine = m.senderRole === 'master';
                        return (
                          <div
                            key={m.id}
                            style={{
                              alignSelf: mine ? 'flex-end' : 'flex-start',
                              maxWidth: '82%',
                              padding: '8px 12px',
                              borderRadius: mine ? '14px 14px 4px 14px' : '14px 14px 14px 4px',
                              background: mine ? 'linear-gradient(135deg, #0f766e, #059669)' : '#ffffff',
                              color: mine ? '#ffffff' : '#0f172a',
                              border: mine ? 'none' : '1px solid #dce5e1',
                              boxShadow: '0 2px 6px rgba(0,0,0,0.05)',
                            }}
                          >
                            <div style={{ fontSize: '0.66rem', fontWeight: 800, opacity: mine ? 0.88 : 0.7, marginBottom: '2px' }}>
                              {m.senderLabel} · {formatTime(m.createdAtMs)}
                            </div>
                            <div style={{ fontSize: '0.81rem', lineHeight: 1.4, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                              {m.text}
                            </div>
                          </div>
                        );
                      })
                    )}
                    <div ref={messagesEndRef} />
                  </div>

                  {chatError && (
                    <div style={{ padding: '5px 12px', fontSize: '0.72rem', color: '#dc2626', background: '#fef2f2' }}>
                      {chatError}
                    </div>
                  )}

                  <form
                    onSubmit={handleSendMessage}
                    style={{
                      padding: '10px',
                      borderTop: '1px solid #e2e8f0',
                      display: 'flex',
                      gap: '8px',
                      background: '#ffffff',
                    }}
                  >
                    <input
                      type="text"
                      value={messageInput}
                      onChange={(e) => setMessageInput(e.target.value)}
                      maxLength={1000}
                      placeholder={
                        selectedThread
                          ? `Reply to ${selectedThread.branchLabel}...`
                          : 'Select a branch first...'
                      }
                      disabled={!selectedThread}
                      style={{
                        flex: 1,
                        padding: '9px 12px',
                        borderRadius: '10px',
                        border: '1px solid #cbd5e1',
                        fontSize: '0.82rem',
                        outline: 'none',
                      }}
                    />
                    <button
                      type="submit"
                      disabled={!selectedThread || !messageInput.trim() || sendBusy}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '5px',
                        padding: '9px 14px',
                        borderRadius: '10px',
                        border: 'none',
                        background: 'linear-gradient(135deg, #0f766e, #059669)',
                        color: '#ffffff',
                        fontWeight: 800,
                        fontSize: '0.8rem',
                        cursor: sendBusy ? 'wait' : 'pointer',
                        opacity: !selectedThread || !messageInput.trim() || sendBusy ? 0.55 : 1,
                      }}
                    >
                      <Send size={14} />
                      {sendBusy ? 'Sending' : 'Send'}
                    </button>
                  </form>
                </div>
              </div>
            ) : (
              /* BRANCH VIEW: DIRECT 1-TO-1 CHAT WITH MASTER */
              <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 }}>
                <div
                  style={{
                    padding: '8px 14px',
                    borderBottom: '1px solid #e2e8f0',
                    background: '#fbfdfc',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontSize: '0.76rem',
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 800, color: '#0f172a' }}>
                    <ShieldCheck size={15} color="#0f766e" />
                    MASTER Control Desk
                  </span>
                  <span style={{ fontWeight: 700, color: presence.masterOnlineCount > 0 ? '#059669' : '#64748b' }}>
                    {presence.masterOnlineCount > 0
                      ? `● Master Online (${presence.masterOnlineCount})`
                      : '○ Master Offline (messages saved)'}
                  </span>
                </div>

                <div style={{ flex: 1, overflowY: 'auto', padding: '12px', display: 'flex', flexDirection: 'column', gap: '8px', background: '#f8faf9' }}>
                  {activeMessages.length === 0 ? (
                    <div style={{ margin: 'auto', textAlign: 'center', color: '#64748b', fontSize: '0.79rem', padding: '18px' }}>
                      Connected as <strong>{chatSession.branchLabel}</strong>. Send a live message directly to <strong>MASTER</strong>.
                    </div>
                  ) : (
                    activeMessages.map((m) => {
                      const mine = m.senderRole === 'branch';
                      return (
                        <div
                          key={m.id}
                          style={{
                            alignSelf: mine ? 'flex-end' : 'flex-start',
                            maxWidth: '84%',
                            padding: '8px 12px',
                            borderRadius: mine ? '14px 14px 4px 14px' : '14px 14px 14px 4px',
                            background: mine ? 'linear-gradient(135deg, #0f766e, #059669)' : '#ffffff',
                            color: mine ? '#ffffff' : '#0f172a',
                            border: mine ? 'none' : '1px solid #dce5e1',
                            boxShadow: '0 2px 6px rgba(0,0,0,0.05)',
                          }}
                        >
                          <div style={{ fontSize: '0.66rem', fontWeight: 800, opacity: mine ? 0.88 : 0.7, marginBottom: '2px' }}>
                            {m.senderLabel} · {formatTime(m.createdAtMs)}
                          </div>
                          <div style={{ fontSize: '0.81rem', lineHeight: 1.4, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                            {m.text}
                          </div>
                        </div>
                      );
                    })
                  )}
                  <div ref={messagesEndRef} />
                </div>

                {chatError && (
                  <div style={{ padding: '5px 12px', fontSize: '0.72rem', color: '#dc2626', background: '#fef2f2' }}>
                    {chatError}
                  </div>
                )}

                <form
                  onSubmit={handleSendMessage}
                  style={{
                    padding: '10px',
                    borderTop: '1px solid #e2e8f0',
                    display: 'flex',
                    gap: '8px',
                    background: '#ffffff',
                  }}
                >
                  <input
                    type="text"
                    value={messageInput}
                    onChange={(e) => setMessageInput(e.target.value)}
                    maxLength={1000}
                    placeholder="Type message to Master..."
                    style={{
                      flex: 1,
                      padding: '9px 12px',
                      borderRadius: '10px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.82rem',
                      outline: 'none',
                    }}
                  />
                  <button
                    type="submit"
                    disabled={!messageInput.trim() || sendBusy}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '9px 14px',
                      borderRadius: '10px',
                      border: 'none',
                      background: 'linear-gradient(135deg, #0f766e, #059669)',
                      color: '#ffffff',
                      fontWeight: 800,
                      fontSize: '0.8rem',
                      cursor: sendBusy ? 'wait' : 'pointer',
                      opacity: !messageInput.trim() || sendBusy ? 0.55 : 1,
                    }}
                  >
                    <Send size={14} />
                    {sendBusy ? 'Sending' : 'Send'}
                  </button>
                </form>
              </div>
            )}
          </div>
        )}
      </div>
    </RealtimeErrorBoundary>
  );
};
