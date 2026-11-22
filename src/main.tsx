import { StrictMode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import {
  auth,
  createDeviceLoginSession,
  detectDeviceMetadata,
  getLocalDateKey,
  signInWithGoogleAccount,
  subscribeAuthState,
  updateDeviceSessionHeartbeat,
  type LocalCapturedSession,
} from './firebase/client';
import {
  CreditLiveDeviceMapsWidget,
  GmpQuotaBanner,
  LocationOpenMapWidget,
  type LiveMapMode,
} from './maps/LiveDeviceMapsApp';

// =========================================================================
// Tier 1 Google Maps Platform Demo Key Quota Defense (Module Root)
// =========================================================================
(window as unknown as { gm_authFailure?: () => void }).gm_authFailure = () => {
  window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
};
const origConsoleError = console.error;
console.error = (...args: unknown[]) => {
  origConsoleError.apply(console, args);
  const msg = args.map((a) => String(a)).join(' ');
  if (msg.includes('OverQuotaMapError') || msg.includes('QuotaExceededError')) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
};

// Mount persistent top-level Quota Banner so it survives modal unmounts
function ensureQuotaBannerMounted() {
  let bannerHost = document.getElementById('gmpQuotaBannerHost');
  if (!bannerHost) {
    bannerHost = document.createElement('div');
    bannerHost.id = 'gmpQuotaBannerHost';
    bannerHost.style.position = 'fixed';
    bannerHost.style.top = '0';
    bannerHost.style.left = '0';
    bannerHost.style.right = '0';
    bannerHost.style.zIndex = '200000';
    document.body.prepend(bannerHost);
  }
  createRoot(bannerHost).render(
    <StrictMode>
      <GmpQuotaBanner />
    </StrictMode>
  );
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', ensureQuotaBannerMounted, { once: true });
} else {
  ensureQuotaBannerMounted();
}

// =========================================================================
// Session & Heartbeat Controller Bridged to index.html
// =========================================================================
let currentSession: LocalCapturedSession | null = null;
let heartbeatTimer: number | null = null;
let locationModalRoot: Root | null = null;
let creditMapsRoot: Root | null = null;
let lastCreditMapsProps: {
  containerId: string;
  initialMode: LiveMapMode;
} | null = null;
let lastLocationModalProps: {
  containerId: string;
  onOpenFullMaps: () => void;
  onContinue: () => void;
} | null = null;

function stopHeartbeat() {
  if (heartbeatTimer !== null) {
    window.clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
}

function startHeartbeat(cloudDocId: string) {
  stopHeartbeat();
  heartbeatTimer = window.setInterval(() => {
    if (!currentSession || !cloudDocId) return;
    currentSession.lastSeenAtMs = Date.now();
    void updateDeviceSessionHeartbeat(cloudDocId, {
      latitude: currentSession.latitude,
      longitude: currentSession.longitude,
      accuracy: currentSession.accuracy,
      status: 'active',
      branchScope: currentSession.branchScope,
    }).catch(() => {
      // Heartbeat errors are logged by handleFirestoreError
    });
  }, 60000);
}

async function syncCurrentSessionToFirestore(): Promise<LocalCapturedSession | null> {
  if (!currentSession) return null;
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return currentSession;

  if (currentSession.syncedToCloud && currentSession.cloudDocId) {
    await updateDeviceSessionHeartbeat(currentSession.cloudDocId, {
      latitude: currentSession.latitude,
      longitude: currentSession.longitude,
      accuracy: currentSession.accuracy,
      status: 'active',
      branchScope: currentSession.branchScope,
    });
    return currentSession;
  }

  const docId = await createDeviceLoginSession({
    latitude: currentSession.latitude,
    longitude: currentSession.longitude,
    accuracy: currentSession.accuracy,
    branchScope: currentSession.branchScope,
    deviceType: currentSession.deviceType,
    browser: currentSession.browser,
    platform: currentSession.platform,
    loginDateKey: currentSession.loginDateKey,
  });

  currentSession = {
    ...currentSession,
    syncedToCloud: true,
    cloudDocId: docId,
    userEmail: user.email || undefined,
    displayName: user.displayName || undefined,
  };
  startHeartbeat(docId);
  rerenderActiveWidgets();
  return currentSession;
}

function rerenderActiveWidgets() {
  if (locationModalRoot && currentSession && lastLocationModalProps) {
    locationModalRoot.render(
      <StrictMode>
        <LocationOpenMapWidget
          session={currentSession}
          onSyncWithGoogle={handleGoogleSignInAndSync}
          onOpenFullMaps={lastLocationModalProps.onOpenFullMaps}
          onContinue={lastLocationModalProps.onContinue}
        />
      </StrictMode>
    );
  }
  if (creditMapsRoot && lastCreditMapsProps) {
    creditMapsRoot.render(
      <StrictMode>
        <CreditLiveDeviceMapsWidget
          initialMode={lastCreditMapsProps.initialMode}
          localSession={currentSession}
          onRequestLocationCapture={() => captureBrowserLocation(currentSession?.branchScope || 'Credit Dashboard')}
          onGoogleSyncComplete={() => {
            void syncCurrentSessionToFirestore();
          }}
        />
      </StrictMode>
    );
  }
}

async function handleGoogleSignInAndSync(): Promise<void> {
  if (!auth.currentUser) {
    await signInWithGoogleAccount();
  }
  await syncCurrentSessionToFirestore();
}

function captureBrowserLocation(branchScope = 'Website Entry'): Promise<LocalCapturedSession> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error('Geolocation is not supported by this browser.'));
      return;
    }

    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const meta = detectDeviceMetadata();
        const now = Date.now();
        const session: LocalCapturedSession = {
          id: currentSession?.id || `local_${now}`,
          branchScope: branchScope || 'Website Entry',
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracy: pos.coords.accuracy || 0,
          deviceType: meta.deviceType,
          browser: meta.browser,
          platform: meta.platform,
          loginDateKey: getLocalDateKey(new Date(now)),
          openedAtMs: currentSession?.openedAtMs || now,
          lastSeenAtMs: now,
          syncedToCloud: currentSession?.syncedToCloud || false,
          cloudDocId: currentSession?.cloudDocId,
          userEmail: auth.currentUser?.email || undefined,
          displayName: auth.currentUser?.displayName || undefined,
        };
        currentSession = session;

        if (auth.currentUser?.emailVerified) {
          try {
            const synced = await syncCurrentSessionToFirestore();
            resolve(synced || session);
            return;
          } catch {
            // Keep local session available even if cloud write fails
          }
        }
        rerenderActiveWidgets();
        resolve(session);
      },
      (geoErr) => {
        if (geoErr.code === geoErr.PERMISSION_DENIED) {
          reject(new Error('Location permission was denied. Please allow location access in your browser to view your live map.'));
        } else if (geoErr.code === geoErr.POSITION_UNAVAILABLE) {
          reject(new Error('Location information is currently unavailable on this device.'));
        } else {
          reject(new Error('Location request timed out. Please try again.'));
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 10000,
      }
    );
  });
}

// Auto-sync pending local session whenever user signs in with Google
subscribeAuthState((user) => {
  if (user?.emailVerified && currentSession && !currentSession.syncedToCloud) {
    void syncCurrentSessionToFirestore();
  }
});

// Mark session ended when closing tab (best effort)
window.addEventListener('beforeunload', () => {
  if (currentSession?.cloudDocId && auth.currentUser?.emailVerified) {
    void updateDeviceSessionHeartbeat(currentSession.cloudDocId, { status: 'ended' });
  }
});

export interface PortalLiveMapsBridgeApi {
  captureLocation: (branchScope?: string) => Promise<LocalCapturedSession>;
  updateBranchScope: (branchScope: string) => void;
  getCurrentSession: () => LocalCapturedSession | null;
  mountLocationOpenMap: (
    containerId: string,
    session: LocalCapturedSession,
    callbacks: { onOpenFullMaps: () => void; onContinue: () => void }
  ) => void;
  unmountLocationOpenMap: () => void;
  mountCreditLiveMaps: (containerId: string, initialMode?: LiveMapMode) => void;
  unmountCreditLiveMaps: () => void;
  endActiveSession: () => Promise<void>;
}

const bridge: PortalLiveMapsBridgeApi = {
  captureLocation: captureBrowserLocation,
  updateBranchScope: (branchScope: string) => {
    if (!currentSession || !branchScope) return;
    currentSession = { ...currentSession, branchScope };
    if (currentSession.cloudDocId && auth.currentUser?.emailVerified) {
      void updateDeviceSessionHeartbeat(currentSession.cloudDocId, { branchScope });
    }
    rerenderActiveWidgets();
  },
  getCurrentSession: () => currentSession,
  mountLocationOpenMap: (containerId, session, callbacks) => {
    currentSession = session;
    const container = document.getElementById(containerId);
    if (!container) return;
    if (locationModalRoot) {
      locationModalRoot.unmount();
      locationModalRoot = null;
    }
    lastLocationModalProps = { containerId, ...callbacks };
    locationModalRoot = createRoot(container);
    locationModalRoot.render(
      <StrictMode>
        <LocationOpenMapWidget
          session={session}
          onSyncWithGoogle={handleGoogleSignInAndSync}
          onOpenFullMaps={callbacks.onOpenFullMaps}
          onContinue={callbacks.onContinue}
        />
      </StrictMode>
    );
  },
  unmountLocationOpenMap: () => {
    if (locationModalRoot) {
      locationModalRoot.unmount();
      locationModalRoot = null;
    }
    lastLocationModalProps = null;
  },
  mountCreditLiveMaps: (containerId, initialMode = 'live') => {
    const container = document.getElementById(containerId);
    if (!container) return;
    if (creditMapsRoot) {
      creditMapsRoot.unmount();
      creditMapsRoot = null;
    }
    lastCreditMapsProps = { containerId, initialMode };
    creditMapsRoot = createRoot(container);
    creditMapsRoot.render(
      <StrictMode>
        <CreditLiveDeviceMapsWidget
          initialMode={initialMode}
          localSession={currentSession}
          onRequestLocationCapture={() => captureBrowserLocation(currentSession?.branchScope || 'Credit Dashboard')}
          onGoogleSyncComplete={() => {
            void syncCurrentSessionToFirestore();
          }}
        />
      </StrictMode>
    );
  },
  unmountCreditLiveMaps: () => {
    if (creditMapsRoot) {
      creditMapsRoot.unmount();
      creditMapsRoot = null;
    }
    lastCreditMapsProps = null;
  },
  endActiveSession: async () => {
    stopHeartbeat();
    if (currentSession?.cloudDocId && auth.currentUser?.emailVerified) {
      try {
        await updateDeviceSessionHeartbeat(currentSession.cloudDocId, { status: 'ended' });
      } catch {
        // ignore on logout
      }
    }
  },
};

(window as unknown as { PortalLiveMapsBridge?: PortalLiveMapsBridgeApi }).PortalLiveMapsBridge =
  bridge;
window.dispatchEvent(new CustomEvent('portal-live-maps-bridge-ready'));
