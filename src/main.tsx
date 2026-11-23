import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { PortalRealtimeWidget } from './chat/PortalRealtimeWidget';

function mountRealtimePortalWidget() {
  let host = document.getElementById('portalRealtimeWidgetHost');
  if (!host) {
    host = document.createElement('div');
    host.id = 'portalRealtimeWidgetHost';
    document.body.appendChild(host);
  }
  createRoot(host).render(
    <StrictMode>
      <PortalRealtimeWidget />
    </StrictMode>
  );
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', mountRealtimePortalWidget, { once: true });
} else {
  mountRealtimePortalWidget();
}
