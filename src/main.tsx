import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { LiveDevicesWidget } from './live/LiveDevicesWidget';

(window as unknown as { __LIVE_DEVICES_WIDGET_MOUNTED__?: boolean }).__LIVE_DEVICES_WIDGET_MOUNTED__ = true;

function mountLiveDevicesWidget() {
  let host = document.getElementById('portalLiveDevicesHost');
  if (!host) {
    host = document.createElement('div');
    host.id = 'portalLiveDevicesHost';
    document.body.appendChild(host);
  }
  createRoot(host).render(
    <StrictMode>
      <LiveDevicesWidget />
    </StrictMode>
  );
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mountLiveDevicesWidget, { once: true });
} else {
  mountLiveDevicesWidget();
}
