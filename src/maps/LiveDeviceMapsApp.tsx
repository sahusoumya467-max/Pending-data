/// <reference types="@types/google.maps" />
import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  APIProvider,
  Map,
  AdvancedMarker,
  Pin,
  InfoWindow,
  useAdvancedMarkerRef,
  useMap,
} from '@vis.gl/react-google-maps';
import type { User } from 'firebase/auth';
import {
  MapPin,
  Radio,
  CalendarClock,
  Navigation,
  Smartphone,
  Monitor,
  Tablet,
  RefreshCw,
  LogIn,
  LogOut,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  Crosshair,
  Clock,
  Layers,
} from 'lucide-react';
import {
  type DeviceLoginRecord,
  type LocalCapturedSession,
  computeDistanceKm,
  getLocalDateKey,
  isAdminUser,
  isSessionLive,
  isSessionToday,
  signInWithGoogleAccount,
  signOutGoogleAccount,
  subscribeAuthState,
  subscribeDeviceLogins,
} from '../firebase/client';

export type LiveMapMode = 'nearby' | 'live' | 'today';

const ATTRIBUTION_IDS = ['gmp_mcp_codeassist_v1_aistudio'];
const DEFAULT_CENTER = { lat: 20.2961, lng: 85.8245 }; // Odisha, India regional default

let cachedRuntimeMapsKey: string | null = null;

export async function resolveMapsApiKey(): Promise<string> {
  const buildKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  if (buildKey) return buildKey;
  if (cachedRuntimeMapsKey !== null) return cachedRuntimeMapsKey;
  try {
    const res = await fetch('/api/maps-client-config', { cache: 'no-store' });
    if (res.ok) {
      const data = await res.json();
      const resolvedKey = typeof data?.apiKey === 'string' ? data.apiKey.trim() : '';
      cachedRuntimeMapsKey = resolvedKey;
      return resolvedKey;
    }
  } catch {
    // ignore fetch error and fall back to empty
  }
  return '';
}

function useMapsApiKey(): { apiKey: string; loadingKey: boolean } {
  const initialKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY || '').trim();
  const [apiKey, setApiKey] = useState<string>(initialKey);
  const [loadingKey, setLoadingKey] = useState<boolean>(!initialKey);

  useEffect(() => {
    if (initialKey) return;
    let active = true;
    resolveMapsApiKey().then((k) => {
      if (active) {
        setApiKey(k);
        setLoadingKey(false);
      }
    });
    return () => {
      active = false;
    };
  }, [initialKey]);

  return { apiKey, loadingKey };
}

/* ============================================================
   CASE A DEMO KEY QUOTA BANNER (ALWAYS MOUNTED AT ROOT)
   ============================================================ */
export const GmpQuotaBanner: React.FC = () => {
  const [quotaExceeded, setQuotaExceeded] = useState(false);

  useEffect(() => {
    const onQuota = () => setQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  if (!quotaExceeded) return null;

  return (
    <div
      className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm"
      style={{
        backgroundColor: '#fffbeb',
        borderBottom: '1px solid #fde68a',
        color: '#78350f',
        padding: '10px 16px',
        fontSize: '0.82rem',
        textAlign: 'center',
        position: 'sticky',
        top: 0,
        zIndex: 50,
        boxShadow: '0 2px 6px rgba(0,0,0,0.08)',
      }}
    >
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 hover:text-amber-800"
          style={{ textDecoration: 'underline', fontWeight: 700, color: '#451a03' }}
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
    </div>
  );
};

/* ============================================================
   ERROR BOUNDARY
   ============================================================ */
interface BoundaryState {
  hasError: boolean;
  message: string;
}

export class MapsErrorBoundary extends React.Component<
  { children: React.ReactNode },
  BoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): BoundaryState {
    return { hasError: true, message: error?.message || 'Unexpected map rendering error.' };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            padding: '20px',
            borderRadius: '14px',
            background: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#991b1b',
            fontSize: '0.88rem',
            fontWeight: 600,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
            <AlertTriangle size={18} />
            <span>Map component encountered an issue</span>
          </div>
          <p style={{ margin: 0, fontWeight: 500, opacity: 0.9 }}>{this.state.message}</p>
        </div>
      );
    }
    return this.props.children;
  }
}

/* ============================================================
   HELPER UI UTILITIES
   ============================================================ */
function formatTimeShort(ms: number): string {
  try {
    return new Date(ms).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  } catch {
    return '--:--';
  }
}

function formatDateTime(ms: number): string {
  try {
    return new Date(ms).toLocaleString([], {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '--';
  }
}

function DeviceIcon({ type, size = 14 }: { type: string; size?: number }) {
  if (type === 'mobile') return <Smartphone size={size} />;
  if (type === 'tablet') return <Tablet size={size} />;
  return <Monitor size={size} />;
}

/* ============================================================
   MAP CAMERA CONTROLLER & ADVANCED MARKER WITH INFOWINDOW
   ============================================================ */
const MapCameraSync: React.FC<{
  focusCoords: { lat: number; lng: number } | null;
  focusZoom?: number;
  fitPoints?: { lat: number; lng: number }[];
  fitTrigger?: number;
}> = ({ focusCoords, focusZoom = 14, fitPoints, fitTrigger }) => {
  const map = useMap();

  useEffect(() => {
    if (!map || !focusCoords) return;
    map.panTo(focusCoords);
    map.setZoom(focusZoom);
  }, [map, focusCoords, focusZoom]);

  useEffect(() => {
    if (!map || !fitPoints || fitPoints.length === 0) return;
    if (fitPoints.length === 1) {
      map.panTo(fitPoints[0]);
      map.setZoom(13);
      return;
    }
    const bounds = new google.maps.LatLngBounds();
    fitPoints.forEach((pt) => bounds.extend(pt));
    map.fitBounds(bounds, 56);
  }, [map, fitPoints, fitTrigger]);

  return null;
};

interface SessionMarkerProps {
  record: DeviceLoginRecord;
  isLive: boolean;
  isSelected: boolean;
  distanceKm?: number | null;
  onSelect: () => void;
  onCloseInfo: () => void;
}

const SessionAdvancedMarker: React.FC<SessionMarkerProps> = ({
  record,
  isLive,
  isSelected,
  distanceKm,
  onSelect,
  onCloseInfo,
}) => {
  const [markerRef, marker] = useAdvancedMarkerRef();

  const pinBg = isLive ? '#059669' : '#0f766e';
  const pinBorder = isLive ? '#064e3b' : '#134e4a';
  const pinGlyph = '#ffffff';

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={{ lat: record.latitude, lng: record.longitude }}
        onClick={onSelect}
        title={`${record.displayName} (${record.branchScope})`}
      >
        <div
          style={{
            position: 'relative',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {isLive && (
            <span
              style={{
                position: 'absolute',
                width: '34px',
                height: '34px',
                borderRadius: '50%',
                background: 'rgba(16, 185, 129, 0.28)',
                border: '2px solid rgba(16, 185, 129, 0.7)',
                pointerEvents: 'none',
              }}
            />
          )}
          <Pin
            background={isSelected ? '#d97706' : pinBg}
            borderColor={isSelected ? '#78350f' : pinBorder}
            glyphColor={pinGlyph}
            scale={isSelected ? 1.25 : 1.05}
          />
        </div>
      </AdvancedMarker>

      {isSelected && marker && (
        <InfoWindow anchor={marker} maxWidth={270} onCloseClick={onCloseInfo}>
          <div style={{ fontFamily: 'Plus Jakarta Sans, sans-serif', color: '#0f172a', padding: '2px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '4px' }}>
              <strong style={{ fontSize: '0.86rem' }}>{record.displayName}</strong>
              <span
                style={{
                  fontSize: '0.68rem',
                  fontWeight: 700,
                  padding: '2px 7px',
                  borderRadius: '999px',
                  background: isLive ? '#dcfce7' : '#f1f5f9',
                  color: isLive ? '#166534' : '#475569',
                }}
              >
                {isLive ? 'LIVE NOW' : 'TODAY'}
              </span>
            </div>
            <div style={{ fontSize: '0.75rem', color: '#334155', lineHeight: 1.45 }}>
              <div><strong>Branch:</strong> {record.branchScope}</div>
              <div><strong>Device:</strong> {record.deviceType.toUpperCase()} · {record.browser} ({record.platform})</div>
              <div><strong>Opened:</strong> {formatDateTime(record.createdAtMs)}</div>
              <div><strong>Last Active:</strong> {formatTimeShort(record.lastSeenAtMs)}</div>
              <div>
                <strong>Coords:</strong> {record.latitude.toFixed(5)}, {record.longitude.toFixed(5)} (±{Math.round(record.accuracy)}m)
              </div>
              {typeof distanceKm === 'number' && (
                <div style={{ color: '#0f766e', fontWeight: 700, marginTop: '3px' }}>
                  Distance: {distanceKm < 1 ? `${Math.round(distanceKm * 1000)} m away` : `${distanceKm.toFixed(2)} km away`}
                </div>
              )}
              {record.isLocalOnly && (
                <div style={{ color: '#b45309', fontSize: '0.7rem', marginTop: '4px' }}>
                  Local session — sign in with Google to save to Firestore
                </div>
              )}
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
};

const CurrentUserPin: React.FC<{ lat: number; lng: number }> = ({ lat, lng }) => (
  <AdvancedMarker position={{ lat, lng }} title="Your Current Device Location">
    <div
      style={{
        width: '18px',
        height: '18px',
        borderRadius: '50%',
        background: '#2563eb',
        border: '3px solid #ffffff',
        boxShadow: '0 0 0 5px rgba(37, 99, 235, 0.28)',
      }}
    />
  </AdvancedMarker>
);

/* ============================================================
   1. WEBSITE-OPEN LOCATION CONFIRMATION MAP WIDGET
   ============================================================ */
export interface LocationOpenMapWidgetProps {
  session: LocalCapturedSession;
  onSyncWithGoogle: () => Promise<void>;
  onOpenFullMaps: () => void;
  onContinue: () => void;
}

export const LocationOpenMapWidget: React.FC<LocationOpenMapWidgetProps> = ({
  session,
  onSyncWithGoogle,
  onOpenFullMaps,
  onContinue,
}) => {
  const { apiKey, loadingKey } = useMapsApiKey();
  const [user, setUser] = useState<User | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [syncError, setSyncError] = useState<string | null>(null);
  const [infoOpen, setInfoOpen] = useState(true);
  const [markerRef, marker] = useAdvancedMarkerRef();

  useEffect(() => subscribeAuthState(setUser), []);

  const handleSync = async () => {
    setSyncing(true);
    setSyncError(null);
    try {
      await onSyncWithGoogle();
    } catch (err) {
      setSyncError(err instanceof Error ? err.message : 'Unable to sync with Google account.');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <MapsErrorBoundary>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
            gap: '8px',
          }}
        >
          <div style={{ background: '#f0fdfa', border: '1px solid #99f6e4', borderRadius: '10px', padding: '10px 12px' }}>
            <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#0f766e', textTransform: 'uppercase' }}>
              Coordinates
            </div>
            <div style={{ fontSize: '0.84rem', fontWeight: 800, color: '#132522', marginTop: '2px' }}>
              {session.latitude.toFixed(5)}, {session.longitude.toFixed(5)}
            </div>
            <div style={{ fontSize: '0.7rem', color: '#475569' }}>Accuracy ±{Math.round(session.accuracy)}m</div>
          </div>

          <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px 12px' }}>
            <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>
              Device &amp; Browser
            </div>
            <div style={{ fontSize: '0.84rem', fontWeight: 800, color: '#132522', marginTop: '2px', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <DeviceIcon type={session.deviceType} size={14} />
              <span>{session.deviceType.toUpperCase()}</span>
            </div>
            <div style={{ fontSize: '0.7rem', color: '#475569' }}>
              {session.browser} · {session.platform}
            </div>
          </div>

          <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px 12px' }}>
            <div style={{ fontSize: '0.68rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>
              Website Open Time
            </div>
            <div style={{ fontSize: '0.84rem', fontWeight: 800, color: '#132522', marginTop: '2px' }}>
              {formatTimeShort(session.openedAtMs)}
            </div>
            <div style={{ fontSize: '0.7rem', color: '#475569' }}>{session.loginDateKey} · {session.branchScope}</div>
          </div>
        </div>

        <div
          style={{
            width: '100%',
            height: '280px',
            borderRadius: '12px',
            overflow: 'hidden',
            border: '1px solid #cbd5e1',
            background: '#e2e8f0',
            position: 'relative',
          }}
        >
          {loadingKey ? (
            <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#475569', fontSize: '0.85rem', fontWeight: 600 }}>
              Loading interactive Google Map...
            </div>
          ) : !apiKey ? (
            <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '18px', textAlign: 'center', color: '#475569', fontSize: '0.84rem' }}>
              <MapPin size={28} color="#0f766e" style={{ marginBottom: '8px' }} />
              <strong>Location Confirmed ({session.latitude.toFixed(4)}, {session.longitude.toFixed(4)})</strong>
              <span style={{ marginTop: '4px', fontSize: '0.76rem' }}>
                Waiting for Google Maps API key environment injection to render map tiles.
              </span>
            </div>
          ) : (
            <APIProvider apiKey={apiKey} libraries={['marker']}>
              <Map
                mapId="DEMO_MAP_ID"
                defaultCenter={{ lat: session.latitude, lng: session.longitude }}
                defaultZoom={15}
                gestureHandling="greedy"
                internalUsageAttributionIds={ATTRIBUTION_IDS}
                style={{ width: '100%', height: '100%' }}
              >
                <AdvancedMarker
                  ref={markerRef}
                  position={{ lat: session.latitude, lng: session.longitude }}
                  onClick={() => setInfoOpen(true)}
                  title="Website Open Location"
                >
                  <Pin background="#059669" borderColor="#064e3b" glyphColor="#ffffff" scale={1.15} />
                </AdvancedMarker>
                {infoOpen && marker && (
                  <InfoWindow anchor={marker} maxWidth={230} onCloseClick={() => setInfoOpen(false)}>
                    <div style={{ fontSize: '0.78rem', color: '#0f172a', lineHeight: 1.4 }}>
                      <strong>Website Opened Here</strong>
                      <div>{session.browser} on {session.platform}</div>
                      <div>{formatDateTime(session.openedAtMs)}</div>
                    </div>
                  </InfoWindow>
                )}
              </Map>
            </APIProvider>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '8px',
            padding: '10px 12px',
            borderRadius: '10px',
            background: session.syncedToCloud ? '#ecfdf5' : '#fffbeb',
            border: session.syncedToCloud ? '1px solid #a7f3d0' : '1px solid #fde68a',
            fontSize: '0.78rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '7px', fontWeight: 700, color: session.syncedToCloud ? '#065f46' : '#92400e' }}>
            {session.syncedToCloud ? (
              <>
                <CheckCircle2 size={16} />
                <span>Saved to Firebase Backend ({user?.email || session.userEmail})</span>
              </>
            ) : (
              <>
                <ShieldCheck size={16} />
                <span>Sign in with Google to sync this live login to Firebase Firestore</span>
              </>
            )}
          </div>
          {!session.syncedToCloud && (
            <button
              type="button"
              onClick={handleSync}
              disabled={syncing}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '6px 12px',
                borderRadius: '8px',
                border: 'none',
                background: '#0f766e',
                color: '#ffffff',
                fontWeight: 700,
                fontSize: '0.76rem',
                cursor: syncing ? 'wait' : 'pointer',
              }}
            >
              <LogIn size={14} />
              {syncing ? 'Signing in...' : 'Sign in & Sync'}
            </button>
          )}
        </div>

        {syncError && (
          <div style={{ fontSize: '0.76rem', color: '#b91c1c', fontWeight: 600 }}>
            {syncError}
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={onOpenFullMaps}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 14px',
              borderRadius: '9px',
              border: '1px solid #0f766e',
              background: '#f0fdfa',
              color: '#0f766e',
              fontWeight: 700,
              fontSize: '0.8rem',
              cursor: 'pointer',
            }}
          >
            <Layers size={15} />
            Live Device Login Maps
          </button>
          <button
            type="button"
            onClick={onContinue}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 18px',
              borderRadius: '9px',
              border: 'none',
              background: 'linear-gradient(135deg, #0f766e, #059669)',
              color: '#ffffff',
              fontWeight: 700,
              fontSize: '0.82rem',
              cursor: 'pointer',
            }}
          >
            Continue to Portal
          </button>
        </div>
      </div>
    </MapsErrorBoundary>
  );
};

/* ============================================================
   2. CREDIT DASHBOARD -> LIVE DEVICE LOGIN MAPS WIDGET
   3 OPTIONS: NEARBY | LIVE LOGIN | TODAY LOGIN
   ============================================================ */
export interface CreditLiveDeviceMapsProps {
  initialMode?: LiveMapMode;
  localSession: LocalCapturedSession | null;
  onRequestLocationCapture: () => Promise<LocalCapturedSession | null>;
  onGoogleSyncComplete?: () => void;
}

export const CreditLiveDeviceMapsWidget: React.FC<CreditLiveDeviceMapsProps> = ({
  initialMode = 'live',
  localSession,
  onRequestLocationCapture,
  onGoogleSyncComplete,
}) => {
  const { apiKey, loadingKey } = useMapsApiKey();
  const [mode, setMode] = useState<LiveMapMode>(initialMode);
  const [radiusKm, setRadiusKm] = useState<number>(25);
  const [user, setUser] = useState<User | null>(null);
  const [cloudRecords, setCloudRecords] = useState<DeviceLoginRecord[]>([]);
  const [dbError, setDbError] = useState<string | null>(null);
  const [authBusy, setAuthBusy] = useState(false);
  const [locating, setLocating] = useState(false);
  const [currentLocal, setCurrentLocal] = useState<LocalCapturedSession | null>(localSession);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [focusCoords, setFocusCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [fitTrigger, setFitTrigger] = useState<number>(0);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    setCurrentLocal(localSession);
  }, [localSession]);

  useEffect(() => {
    const timer = window.setInterval(() => setNowMs(Date.now()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    return subscribeAuthState((u) => {
      setUser(u);
      if (!u) {
        setCloudRecords([]);
        setDbError(null);
      }
    });
  }, []);

  useEffect(() => {
    if (!user || !user.emailVerified) return;
    setDbError(null);
    const unsub = subscribeDeviceLogins(
      user,
      (records) => {
        setCloudRecords(records);
        setDbError(null);
      },
      (errMsg) => setDbError(errMsg)
    );
    return () => unsub();
  }, [user]);

  const allRecords = useMemo<DeviceLoginRecord[]>(() => {
    const list = [...cloudRecords];
    if (
      currentLocal &&
      !list.some((r) => r.id === currentLocal.cloudDocId || r.id === currentLocal.id)
    ) {
      list.unshift({
        id: currentLocal.id,
        uid: user?.uid || 'local',
        userEmail: user?.email || 'Local Session',
        displayName: user?.displayName || 'This Device (Current Open)',
        branchScope: currentLocal.branchScope,
        latitude: currentLocal.latitude,
        longitude: currentLocal.longitude,
        accuracy: currentLocal.accuracy,
        deviceType: currentLocal.deviceType,
        browser: currentLocal.browser,
        platform: currentLocal.platform,
        loginDateKey: currentLocal.loginDateKey,
        status: 'active',
        createdAtMs: currentLocal.openedAtMs,
        lastSeenAtMs: currentLocal.lastSeenAtMs,
        isLocalOnly: !currentLocal.syncedToCloud,
      });
    }
    return list;
  }, [cloudRecords, currentLocal, user]);

  const todayKey = getLocalDateKey(new Date(nowMs));
  const originLat = currentLocal?.latitude ?? null;
  const originLng = currentLocal?.longitude ?? null;

  const liveRecords = useMemo(
    () => allRecords.filter((r) => isSessionLive(r, nowMs)),
    [allRecords, nowMs]
  );

  const todayRecords = useMemo(
    () => allRecords.filter((r) => isSessionToday(r, todayKey)),
    [allRecords, todayKey]
  );

  const nearbyRecords = useMemo(() => {
    const withDist = allRecords.map((r) => ({
      record: r,
      distanceKm:
        originLat !== null && originLng !== null
          ? computeDistanceKm(originLat, originLng, r.latitude, r.longitude)
          : null,
    }));
    const filtered =
      radiusKm > 0 && originLat !== null && originLng !== null
        ? withDist.filter((item) => item.distanceKm !== null && item.distanceKm <= radiusKm)
        : withDist;
    filtered.sort((a, b) => {
      if (a.distanceKm === null && b.distanceKm === null) {
        return b.record.lastSeenAtMs - a.record.lastSeenAtMs;
      }
      if (a.distanceKm === null) return 1;
      if (b.distanceKm === null) return -1;
      return a.distanceKm - b.distanceKm;
    });
    return filtered;
  }, [allRecords, originLat, originLng, radiusKm]);

  const visibleEntries = useMemo(() => {
    if (mode === 'nearby') return nearbyRecords;
    const base = mode === 'live' ? liveRecords : todayRecords;
    return base.map((record) => ({
      record,
      distanceKm:
        originLat !== null && originLng !== null
          ? computeDistanceKm(originLat, originLng, record.latitude, record.longitude)
          : null,
    }));
  }, [mode, nearbyRecords, liveRecords, todayRecords, originLat, originLng]);

  const fitPoints = useMemo(
    () => visibleEntries.map((e) => ({ lat: e.record.latitude, lng: e.record.longitude })),
    [visibleEntries]
  );

  const defaultMapCenter = useMemo(() => {
    if (originLat !== null && originLng !== null) return { lat: originLat, lng: originLng };
    if (visibleEntries.length > 0) {
      return {
        lat: visibleEntries[0].record.latitude,
        lng: visibleEntries[0].record.longitude,
      };
    }
    return DEFAULT_CENTER;
  }, [originLat, originLng, visibleEntries]);

  const handleSignIn = useCallback(async () => {
    setAuthBusy(true);
    setDbError(null);
    try {
      await signInWithGoogleAccount();
      onGoogleSyncComplete?.();
    } catch (err) {
      setDbError(err instanceof Error ? err.message : 'Google sign-in canceled or failed.');
    } finally {
      setAuthBusy(false);
    }
  }, [onGoogleSyncComplete]);

  const handleSignOut = useCallback(async () => {
    setAuthBusy(true);
    try {
      await signOutGoogleAccount();
    } finally {
      setAuthBusy(false);
    }
  }, []);

  const handleDetectMyLocation = useCallback(async () => {
    setLocating(true);
    setDbError(null);
    try {
      const captured = await onRequestLocationCapture();
      if (captured) {
        setCurrentLocal(captured);
        setFocusCoords({ lat: captured.latitude, lng: captured.longitude });
      }
    } catch (err) {
      setDbError(err instanceof Error ? err.message : 'Unable to capture device GPS location.');
    } finally {
      setLocating(false);
    }
  }, [onRequestLocationCapture]);

  const handleFocusRecord = (rec: DeviceLoginRecord) => {
    setSelectedId(rec.id);
    setFocusCoords({ lat: rec.latitude, lng: rec.longitude });
  };

  const adminMode = isAdminUser(user);

  return (
    <MapsErrorBoundary>
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
        {/* Top Mode Selector Bar: 3 Requested Options (Nearby / Live Login / Today Login) */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
            padding: '10px 14px',
            borderRadius: '12px',
            background: '#f8fafc',
            border: '1px solid #dce5e1',
          }}
        >
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }} role="tablist" aria-label="Device login map views">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'nearby'}
              onClick={() => {
                setMode('nearby');
                setFitTrigger((n) => n + 1);
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                padding: '9px 15px',
                borderRadius: '10px',
                border: mode === 'nearby' ? '1.5px solid #0f766e' : '1px solid #cbd5e1',
                background: mode === 'nearby' ? 'linear-gradient(135deg, #0f766e, #0d9488)' : '#ffffff',
                color: mode === 'nearby' ? '#ffffff' : '#1e293b',
                fontWeight: 800,
                fontSize: '0.82rem',
                cursor: 'pointer',
              }}
            >
              <Navigation size={15} />
              <span>Nearby</span>
              <span
                style={{
                  fontSize: '0.7rem',
                  padding: '1px 7px',
                  borderRadius: '999px',
                  background: mode === 'nearby' ? 'rgba(255,255,255,0.22)' : '#e2e8f0',
                  color: mode === 'nearby' ? '#ffffff' : '#334155',
                }}
              >
                {nearbyRecords.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={mode === 'live'}
              onClick={() => {
                setMode('live');
                setFitTrigger((n) => n + 1);
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                padding: '9px 15px',
                borderRadius: '10px',
                border: mode === 'live' ? '1.5px solid #059669' : '1px solid #cbd5e1',
                background: mode === 'live' ? 'linear-gradient(135deg, #059669, #10b981)' : '#ffffff',
                color: mode === 'live' ? '#ffffff' : '#1e293b',
                fontWeight: 800,
                fontSize: '0.82rem',
                cursor: 'pointer',
              }}
            >
              <Radio size={15} />
              <span>Live Login</span>
              <span
                style={{
                  fontSize: '0.7rem',
                  padding: '1px 7px',
                  borderRadius: '999px',
                  background: mode === 'live' ? 'rgba(255,255,255,0.22)' : '#dcfce7',
                  color: mode === 'live' ? '#ffffff' : '#166534',
                }}
              >
                {liveRecords.length}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={mode === 'today'}
              onClick={() => {
                setMode('today');
                setFitTrigger((n) => n + 1);
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                padding: '9px 15px',
                borderRadius: '10px',
                border: mode === 'today' ? '1.5px solid #d97706' : '1px solid #cbd5e1',
                background: mode === 'today' ? 'linear-gradient(135deg, #d97706, #ea580c)' : '#ffffff',
                color: mode === 'today' ? '#ffffff' : '#1e293b',
                fontWeight: 800,
                fontSize: '0.82rem',
                cursor: 'pointer',
              }}
            >
              <CalendarClock size={15} />
              <span>Today Login</span>
              <span
                style={{
                  fontSize: '0.7rem',
                  padding: '1px 7px',
                  borderRadius: '999px',
                  background: mode === 'today' ? 'rgba(255,255,255,0.22)' : '#fef3c7',
                  color: mode === 'today' ? '#ffffff' : '#92400e',
                }}
              >
                {todayRecords.length}
              </span>
            </button>
          </div>

          {/* Auth + GPS Controls */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            {mode === 'nearby' && (
              <select
                aria-label="Nearby radius filter"
                value={radiusKm}
                onChange={(e) => setRadiusKm(Number(e.target.value))}
                style={{
                  padding: '7px 10px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  color: '#0f172a',
                  background: '#ffffff',
                }}
              >
                <option value={5}>Within 5 km</option>
                <option value={25}>Within 25 km</option>
                <option value={100}>Within 100 km</option>
                <option value={0}>All Distances</option>
              </select>
            )}

            <button
              type="button"
              onClick={handleDetectMyLocation}
              disabled={locating}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '7px 11px',
                borderRadius: '8px',
                border: '1px solid #0f766e',
                background: '#f0fdfa',
                color: '#0f766e',
                fontSize: '0.76rem',
                fontWeight: 700,
                cursor: locating ? 'wait' : 'pointer',
              }}
            >
              <Crosshair size={14} />
              {locating ? 'Locating...' : 'Update GPS'}
            </button>

            <button
              type="button"
              onClick={() => setFitTrigger((n) => n + 1)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '7px 11px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#334155',
                fontSize: '0.76rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <RefreshCw size={13} />
              Fit Map
            </button>

            {user ? (
              <button
                type="button"
                onClick={handleSignOut}
                disabled={authBusy}
                title={`Signed in as ${user.email}`}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '7px 11px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: '#ffffff',
                  color: '#0f172a',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <ShieldCheck size={14} color="#059669" />
                <span>{adminMode ? 'Admin DB' : 'My Synced DB'}</span>
                <LogOut size={13} color="#64748b" />
              </button>
            ) : (
              <button
                type="button"
                onClick={handleSignIn}
                disabled={authBusy}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '7px 12px',
                  borderRadius: '8px',
                  border: 'none',
                  background: '#132522',
                  color: '#ffffff',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <LogIn size={14} />
                {authBusy ? 'Connecting...' : 'Sign in with Google'}
              </button>
            )}
          </div>
        </div>

        {/* Status / Auth Guidance Strip */}
        {!user && (
          <div
            style={{
              padding: '9px 13px',
              borderRadius: '10px',
              background: '#fffbeb',
              border: '1px solid #fde68a',
              color: '#92400e',
              fontSize: '0.78rem',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '8px',
            }}
          >
            <span>
              Sign in with Google to load &amp; persist real-time device login locations from Firebase Firestore.
            </span>
          </div>
        )}

        {dbError && (
          <div
            style={{
              padding: '9px 13px',
              borderRadius: '10px',
              background: '#fef2f2',
              border: '1px solid #fecaca',
              color: '#991b1b',
              fontSize: '0.76rem',
              fontWeight: 600,
            }}
          >
            Database notice: {dbError}
          </div>
        )}

        {/* Split Layout: Interactive Google Map + Live Session Feed */}
        <style>{`
          .live-maps-split-grid {
            display: grid;
            grid-template-columns: minmax(0, 2fr) minmax(280px, 1fr);
            gap: 14px;
            align-items: stretch;
          }
          .live-maps-canvas-box {
            min-height: 440px;
            height: 460px;
            border-radius: 14px;
            overflow: hidden;
            border: 1px solid #cbd5e1;
            background: #e2e8f0;
            position: relative;
          }
          @media (max-width: 860px) {
            .live-maps-split-grid {
              grid-template-columns: 1fr;
            }
            .live-maps-canvas-box {
              min-height: 340px;
              height: 350px;
            }
          }
        `}</style>
        <div className="live-maps-split-grid">
          {/* Interactive Map Panel (Explicit CSS height required by CF2) */}
          <div className="live-maps-canvas-box">
            {loadingKey ? (
              <div style={{ height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#475569', fontWeight: 700 }}>
                Initializing Google Maps Platform...
              </div>
            ) : !apiKey ? (
              <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: '24px', textAlign: 'center', color: '#334155' }}>
                <MapPin size={32} color="#0f766e" style={{ marginBottom: '10px' }} />
                <strong>Google Maps API Key Not Yet Loaded</strong>
                <span style={{ fontSize: '0.8rem', marginTop: '6px', maxWidth: '420px' }}>
                  Ensure VITE_GOOGLE_MAPS_API_KEY is available in the runtime environment to display interactive tiles.
                </span>
              </div>
            ) : (
              <APIProvider apiKey={apiKey} libraries={['marker']}>
                <Map
                  mapId="DEMO_MAP_ID"
                  defaultCenter={defaultMapCenter}
                  defaultZoom={originLat !== null ? 12 : 6}
                  gestureHandling="greedy"
                  internalUsageAttributionIds={ATTRIBUTION_IDS}
                  style={{ width: '100%', height: '100%' }}
                >
                  <MapCameraSync
                    focusCoords={focusCoords}
                    fitPoints={fitPoints}
                    fitTrigger={fitTrigger}
                  />

                  {originLat !== null && originLng !== null && (
                    <CurrentUserPin lat={originLat} lng={originLng} />
                  )}

                  {visibleEntries.map(({ record, distanceKm }) => (
                    <SessionAdvancedMarker
                      key={record.id}
                      record={record}
                      isLive={isSessionLive(record, nowMs)}
                      isSelected={selectedId === record.id}
                      distanceKm={distanceKm}
                      onSelect={() => setSelectedId(record.id)}
                      onCloseInfo={() => setSelectedId(null)}
                    />
                  ))}
                </Map>
              </APIProvider>
            )}
          </div>

          {/* Right Feed List */}
          <div
            style={{
              height: '460px',
              display: 'flex',
              flexDirection: 'column',
              borderRadius: '14px',
              border: '1px solid #d9e2de',
              background: '#ffffff',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                padding: '12px 14px',
                borderBottom: '1px solid #e6efeb',
                background: '#f4f7f5',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <strong style={{ fontSize: '0.84rem', color: '#132522' }}>
                {mode === 'nearby'
                  ? 'Nearby Devices'
                  : mode === 'live'
                  ? 'Active Live Logins'
                  : `Today's Logins (${todayKey})`}
              </strong>
              <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#0f766e' }}>
                {visibleEntries.length} pin{visibleEntries.length === 1 ? '' : 's'}
              </span>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', padding: '10px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {visibleEntries.length === 0 ? (
                <div style={{ padding: '26px 14px', textAlign: 'center', color: '#64748b', fontSize: '0.8rem' }}>
                  <MapPin size={24} style={{ margin: '0 auto 8px', opacity: 0.6 }} />
                  <div style={{ fontWeight: 700, marginBottom: '4px' }}>
                    {mode === 'nearby' && originLat === null
                      ? 'Enable GPS to find nearby logins'
                      : 'No matching device logins yet'}
                  </div>
                  <div>
                    Click <strong>Update GPS</strong> or open the website with Location Confirmation enabled to plot live sessions here.
                  </div>
                </div>
              ) : (
                visibleEntries.map(({ record, distanceKm }) => {
                  const live = isSessionLive(record, nowMs);
                  const active = selectedId === record.id;
                  return (
                    <button
                      key={record.id}
                      type="button"
                      onClick={() => handleFocusRecord(record)}
                      style={{
                        textAlign: 'left',
                        width: '100%',
                        padding: '10px 12px',
                        borderRadius: '10px',
                        border: active ? '1.5px solid #0f766e' : '1px solid #e2e8f0',
                        background: active ? '#f0fdfa' : '#ffffff',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                        <span style={{ fontSize: '0.8rem', fontWeight: 800, color: '#132522' }}>
                          {record.displayName}
                        </span>
                        <span
                          style={{
                            fontSize: '0.66rem',
                            fontWeight: 800,
                            padding: '2px 7px',
                            borderRadius: '999px',
                            background: live ? '#dcfce7' : '#fef3c7',
                            color: live ? '#166534' : '#92400e',
                          }}
                        >
                          {live ? 'LIVE' : 'LOGGED'}
                        </span>
                      </div>

                      <div style={{ fontSize: '0.73rem', color: '#475569', display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                        <DeviceIcon type={record.deviceType} size={13} />
                        <span>{record.deviceType}</span>
                        <span>·</span>
                        <span>{record.browser}</span>
                        <span>·</span>
                        <span>{record.branchScope}</span>
                      </div>

                      <div style={{ fontSize: '0.7rem', color: '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '2px' }}>
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <Clock size={11} />
                          {formatTimeShort(record.lastSeenAtMs)}
                        </span>
                        {typeof distanceKm === 'number' ? (
                          <strong style={{ color: '#0f766e' }}>
                            {distanceKm < 1
                              ? `${Math.round(distanceKm * 1000)} m`
                              : `${distanceKm.toFixed(1)} km`}
                          </strong>
                        ) : (
                          <span>
                            {record.latitude.toFixed(3)}, {record.longitude.toFixed(3)}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </div>
    </MapsErrorBoundary>
  );
};
