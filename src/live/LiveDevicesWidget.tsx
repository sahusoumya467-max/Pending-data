import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Users,
  X,
  Smartphone,
  Monitor,
  Tablet,
  Globe,
  Wifi,
  WifiOff,
} from 'lucide-react';
import {
  heartbeatLiveDeviceSession,
  registerLiveDeviceSession,
  subscribeLiveDevices,
  type FirestoreLiveDevice,
} from '../firebase/client';

const LIVE_TTL_MS = 60_000;
const HEARTBEAT_MS = 18_000;

function generateDeviceId(): string {
  return `dev_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function detectDeviceMeta(): {
  deviceType: 'mobile' | 'tablet' | 'desktop';
  browser: string;
  pageHost: string;
} {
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

  const pageHost = (window.location.hostname || 'webpage').slice(0, 120);
  return { deviceType, browser, pageHost };
}

function formatTime(ms: number): string {
  try {
    return new Date(ms).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  } catch {
    return '--:--';
  }
}

function formatHostLabel(host: string): string {
  const h = (host || '').toLowerCase();
  if (h.includes('github.io')) return 'GitHub Link';
  if (h.includes('run.app')) return 'Live Link';
  if (h === 'localhost' || h === '127.0.0.1') return 'Local';
  return host || 'Web Link';
}

function DeviceTypeIcon({ type, size = 13 }: { type: string; size?: number }) {
  if (type === 'mobile') return <Smartphone size={size} />;
  if (type === 'tablet') return <Tablet size={size} />;
  return <Monitor size={size} />;
}

class LiveDevicesErrorBoundary extends React.Component<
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

export const LiveDevicesWidget: React.FC = () => {
  const meta = useMemo(() => detectDeviceMeta(), []);
  const [activeDeviceId, setActiveDeviceId] = useState<string>(() => generateDeviceId());
  const [connected, setConnected] = useState(false);
  const [rawDevices, setRawDevices] = useState<FirestoreLiveDevice[]>([]);
  const [nowTick, setNowTick] = useState(() => Date.now());
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const roleRef = useRef<'master' | 'branch' | 'guest'>('guest');
  const labelRef = useRef<string>('Login Screen');

  // Pick up any active portal role already logged in before mount
  useEffect(() => {
    const existing = (window as unknown as {
      __PORTAL_ACTIVE_USER__?: { role: 'master' | 'branch'; label: string } | null;
    }).__PORTAL_ACTIVE_USER__;
    if (existing && (existing.role === 'master' || existing.role === 'branch')) {
      roleRef.current = existing.role;
      labelRef.current = existing.label || (existing.role === 'master' ? 'MASTER' : 'Branch');
    }
  }, []);

  // Register live device in Firebase Firestore & maintain heartbeat
  useEffect(() => {
    let active = true;
    let sessionDeviceId = generateDeviceId();
    let registered = false;
    let registerPromise: Promise<void> | null = null;
    let needsPostRegisterSync = false;

    setActiveDeviceId(sessionDeviceId);

    const registerNewSession = async () => {
      if (!active) return;
      if (registerPromise) {
        needsPostRegisterSync = true;
        return registerPromise;
      }

      const nextId = generateDeviceId();
      sessionDeviceId = nextId;
      registered = false;
      setActiveDeviceId(nextId);

      const pending = (async () => {
        try {
          await registerLiveDeviceSession({
            deviceId: nextId,
            role: roleRef.current,
            branchLabel: labelRef.current,
            deviceType: meta.deviceType,
            browser: meta.browser,
            pageHost: meta.pageHost,
          });
          if (!active) {
            // Component unmounted (e.g. StrictMode first pass) while create was in flight; clean up doc
            void heartbeatLiveDeviceSession({
              deviceId: nextId,
              role: roleRef.current,
              branchLabel: labelRef.current,
              status: 'offline',
            }).catch(() => {});
            return;
          }
          registered = true;
          setConnected(true);
          setErrorMsg(null);
        } catch {
          if (active) setConnected(false);
        } finally {
          registerPromise = null;
          if (active && registered && needsPostRegisterSync) {
            needsPostRegisterSync = false;
            void sendHeartbeat();
          }
        }
      })();

      registerPromise = pending;
      return pending;
    };

    const sendHeartbeat = async () => {
      if (!active) return;
      if (registerPromise) {
        needsPostRegisterSync = true;
        return;
      }
      if (!registered) {
        await registerNewSession();
        return;
      }
      const targetId = sessionDeviceId;
      try {
        await heartbeatLiveDeviceSession({
          deviceId: targetId,
          role: roleRef.current,
          branchLabel: labelRef.current,
          status: 'online',
        });
        if (active) setConnected(true);
      } catch {
        // Doc was marked offline or removed — open a fresh session ID instead of overwriting old doc
        registered = false;
        await registerNewSession();
      }
    };

    const markOffline = () => {
      if (!registered) return;
      const targetId = sessionDeviceId;
      registered = false;
      void heartbeatLiveDeviceSession({
        deviceId: targetId,
        role: roleRef.current,
        branchLabel: labelRef.current,
        status: 'offline',
      }).catch(() => {});
    };

    void registerNewSession();

    const hbTimer = window.setInterval(() => {
      if (document.visibilityState === 'hidden') return;
      void sendHeartbeat();
    }, HEARTBEAT_MS);

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void sendHeartbeat();
      }
    };

    const onPortalLogin = (e: Event) => {
      const detail = (e as CustomEvent<{ role?: 'master' | 'branch'; label?: string }>).detail;
      if (detail?.role === 'master' || detail?.role === 'branch') {
        roleRef.current = detail.role;
        labelRef.current = detail.label || (detail.role === 'master' ? 'MASTER' : 'Branch');
        void sendHeartbeat();
      }
    };

    const onPortalLogout = () => {
      roleRef.current = 'guest';
      labelRef.current = 'Login Screen';
      void sendHeartbeat();
    };

    const onTogglePopover = () => {
      setPopoverOpen((v) => !v);
    };

    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', markOffline);
    window.addEventListener('beforeunload', markOffline);
    window.addEventListener('portal-auth-login', onPortalLogin);
    window.addEventListener('portal-auth-logout', onPortalLogout);
    window.addEventListener('portal-toggle-live-devices', onTogglePopover);

    return () => {
      active = false;
      window.clearInterval(hbTimer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', markOffline);
      window.removeEventListener('beforeunload', markOffline);
      window.removeEventListener('portal-auth-login', onPortalLogin);
      window.removeEventListener('portal-auth-logout', onPortalLogout);
      window.removeEventListener('portal-toggle-live-devices', onTogglePopover);
      markOffline();
    };
  }, [meta]);

  // Real-time Firestore listener for all online devices across GitHub Pages & preview links
  useEffect(() => {
    const unsub = subscribeLiveDevices(
      (devices) => {
        setRawDevices(devices);
        setConnected(true);
        setErrorMsg(null);
      },
      (msg) => {
        setErrorMsg(msg);
      }
    );
    const pruneTimer = window.setInterval(() => setNowTick(Date.now()), 10_000);
    return () => {
      unsub();
      window.clearInterval(pruneTimer);
    };
  }, []);

  const activeDevices = useMemo(() => {
    const fresh = rawDevices
      .filter((d) => d.status === 'online' && nowTick - d.lastSeenAtMs <= LIVE_TTL_MS)
      .sort((a, b) => b.lastSeenAtMs - a.lastSeenAtMs);

    // Ensure current device is always shown immediately even before first snapshot round-trip
    if (!fresh.some((d) => d.deviceId === activeDeviceId)) {
      fresh.unshift({
        deviceId: activeDeviceId,
        role: roleRef.current,
        branchLabel: labelRef.current,
        deviceType: meta.deviceType,
        browser: meta.browser,
        pageHost: meta.pageHost,
        status: 'online',
        openedAtMs: nowTick,
        lastSeenAtMs: nowTick,
      });
    }
    return fresh;
  }, [rawDevices, nowTick, meta, activeDeviceId]);

  const counts = useMemo(() => {
    let master = 0;
    let branch = 0;
    let guest = 0;
    activeDevices.forEach((d) => {
      if (d.role === 'master') master += 1;
      else if (d.role === 'branch') branch += 1;
      else guest += 1;
    });
    return { total: activeDevices.length, master, branch, guest };
  }, [activeDevices]);

  // Sync topbar Live Devices count badge in index.html
  useEffect(() => {
    const badge = document.getElementById('topbarLiveDeviceCountValue');
    if (badge) {
      badge.textContent = String(counts.total);
    }
  }, [counts.total]);

  return (
    <LiveDevicesErrorBoundary>
      <style>{`
        .ldw-root {
          font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, sans-serif;
        }
        .ldw-pill {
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
        .ldw-pill:hover {
          transform: translateY(-2px);
          box-shadow: 0 14px 32px rgba(5, 150, 105, 0.32);
        }
        .ldw-dot {
          width: 9px;
          height: 9px;
          border-radius: 50%;
          flex-shrink: 0;
          box-shadow: 0 0 0 4px rgba(16, 185, 129, 0.28);
        }
        .ldw-popover {
          position: fixed;
          bottom: 66px;
          left: 18px;
          z-index: 146000;
          width: 340px;
          max-width: calc(100vw - 24px);
          background: #ffffff;
          color: #0f172a;
          border-radius: 16px;
          border: 1px solid #d7e4df;
          box-shadow: 0 18px 46px rgba(0, 0, 0, 0.26);
          overflow: hidden;
        }
        @media (max-width: 680px) {
          .ldw-pill {
            bottom: 12px;
            left: 12px;
            padding: 8px 12px;
            font-size: 0.73rem;
          }
          .ldw-popover {
            left: 12px;
            right: 12px;
            bottom: 58px;
            width: auto;
          }
        }
      `}</style>

      <div className="ldw-root">
        <button
          type="button"
          className="ldw-pill"
          onClick={() => setPopoverOpen((v) => !v)}
          title="Live devices currently viewing this link"
        >
          <span
            className="ldw-dot"
            style={{ background: connected ? '#10b981' : '#f59e0b' }}
          />
          <Users size={14} />
          <span>
            Live Open: <strong>{counts.total}</strong>{' '}
            {counts.total === 1 ? 'Device' : 'Devices'}
          </span>
        </button>

        {popoverOpen && (
          <div className="ldw-popover" role="dialog" aria-label="Live open devices">
            <div
              style={{
                padding: '12px 14px',
                background: 'linear-gradient(135deg, #0f766e, #065f46)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '8px',
              }}
            >
              <div>
                <div style={{ fontSize: '0.86rem', fontWeight: 800, display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Users size={15} />
                  <span>Live Link Open Right Now</span>
                </div>
                <div style={{ fontSize: '0.7rem', opacity: 0.9, display: 'flex', alignItems: 'center', gap: '5px', marginTop: '2px' }}>
                  {connected ? <Wifi size={11} /> : <WifiOff size={11} />}
                  <span>
                    {counts.total} active {counts.total === 1 ? 'device' : 'devices'} (Real-Time Cloud)
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPopoverOpen(false)}
                aria-label="Close live devices panel"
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
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#065f46' }}>{counts.master}</div>
                  <div style={{ fontSize: '0.67rem', fontWeight: 700, color: '#047857' }}>Master</div>
                </div>
                <div style={{ background: '#f0fdfa', border: '1px solid #99f6e4', borderRadius: '10px', padding: '8px', textAlign: 'center' }}>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#0f766e' }}>{counts.branch}</div>
                  <div style={{ fontSize: '0.67rem', fontWeight: 700, color: '#0f766e' }}>Branches</div>
                </div>
                <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '8px', textAlign: 'center' }}>
                  <div style={{ fontSize: '1.1rem', fontWeight: 800, color: '#334155' }}>{counts.guest}</div>
                  <div style={{ fontSize: '0.67rem', fontWeight: 700, color: '#64748b' }}>On Login</div>
                </div>
              </div>

              {errorMsg && (
                <div style={{ fontSize: '0.7rem', color: '#b91c1c', background: '#fef2f2', padding: '6px 8px', borderRadius: '8px', marginBottom: '8px' }}>
                  Sync warning: reconnecting to live cloud database...
                </div>
              )}

              <div style={{ fontSize: '0.72rem', fontWeight: 800, color: '#475569', marginBottom: '6px', textTransform: 'uppercase' }}>
                Connected Devices ({activeDevices.length})
              </div>
              <div style={{ maxHeight: '220px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                {activeDevices.map((d) => {
                  const isMe = d.deviceId === activeDeviceId;
                  return (
                    <div
                      key={d.deviceId}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        padding: '8px 10px',
                        borderRadius: '10px',
                        background: isMe ? '#ecfdf5' : '#f8fafc',
                        border: isMe ? '1px solid #a7f3d0' : '1px solid #e2e8f0',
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
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 700, color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {d.branchLabel}{isMe ? ' (This Device)' : ''}
                          </div>
                          <div style={{ fontSize: '0.65rem', color: '#64748b', display: 'flex', alignItems: 'center', gap: '4px' }}>
                            <Globe size={10} />
                            <span>{formatHostLabel(d.pageHost)} · {d.browser}</span>
                          </div>
                        </div>
                      </div>
                      <span style={{ fontSize: '0.68rem', color: '#64748b', flexShrink: 0, fontWeight: 600 }}>
                        {formatTime(d.openedAtMs)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    </LiveDevicesErrorBoundary>
  );
};
