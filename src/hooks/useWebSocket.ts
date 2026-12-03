import {useEffect, useRef} from 'react';

export function useRealtimeSocket(
  onMessage: (event: Record<string, unknown>) => void,
  adminToken?: string | null,
) {
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  useEffect(() => {
    let ws: WebSocket | null = null;
    let reconnectTimer: number | null = null;
    let stopped = false;
    let openedOnce = false;
    let failedAttempts = 0;

    const connect = () => {
      if (stopped) return;
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const url = `${protocol}//${window.location.host}/ws`;
      ws = new WebSocket(url);

      ws.onopen = () => {
        openedOnce = true;
        failedAttempts = 0;
        if (adminToken && ws?.readyState === WebSocket.OPEN) {
          ws.send(JSON.stringify({type: 'auth', token: adminToken}));
        }
      };

      ws.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(evt.data) as Record<string, unknown>;
          onMessageRef.current(parsed);
        } catch {
          // Ignore invalid JSON
        }
      };

      ws.onclose = () => {
        if (stopped) return;
        if (!openedOnce) {
          failedAttempts += 1;
          if (failedAttempts >= 2) {
            return;
          }
        }
        reconnectTimer = window.setTimeout(connect, 2500);
      };

      ws.onerror = () => {
        ws?.close();
      };
    };

    connect();

    return () => {
      stopped = true;
      if (reconnectTimer) window.clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, [adminToken]);
}
