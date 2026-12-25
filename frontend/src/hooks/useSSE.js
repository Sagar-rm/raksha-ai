import { useEffect, useState } from 'react';
import { api } from '../services/api';
import { getToken } from '../services/authService';

// Native EventSource cannot send the bearer header required by FastAPI.
// Frames only invalidate REST reads. The pages keep polling independently.
export function useSSE(path, { enabled = true, onMessage }) {
  const [isConnected, setConnected] = useState(false);
  useEffect(() => {
    const token = getToken();
    if (!enabled || !path || !token) return;
    let stopped = false;
    let controller, retry, watchdog;
    let delay = 1000;

    async function connect() {
      if (stopped || getToken() !== token) return;
      controller = new AbortController();
      const arm = () => {
        clearTimeout(watchdog);
        watchdog = setTimeout(() => controller.abort(), 45000);
      };
      arm();
      try {
        const res = await fetch(api.getUri({ url: path }), {
          headers: { Authorization: 'Bearer ' + token, Accept: 'text/event-stream' },
          cache: 'no-store', redirect: 'error', signal: controller.signal,
        });
        if (res.status === 401 || res.status === 403) {
          if (!stopped && path === '/api/auth/events') onMessage({type:'revoked'});
          stopped = true;
          return;
        }
        if (!res.ok || !res.headers.get('content-type')?.startsWith('text/event-stream')) return;
        const reader = res.body.getReader();
        const decoder = new TextDecoder();
        let buffer = '';
        while (!stopped) {
          const { value, done } = await reader.read();
          if (done || stopped || getToken() !== token) return;
          buffer += decoder.decode(value, { stream: true });
          const frames = buffer.split(/\r?\n\r?\n/);
          buffer = frames.pop();
          if (buffer.length > 4194304) return;
          for (const frame of frames) {
            const data = frame.split(/\r?\n/).filter(line => line.startsWith('data:'))
              .map(line => line.slice(5)).join('\n');
            if (!data) continue;
            const event = JSON.parse(data);
            arm();
            setConnected(true);
            if (event.type !== 'heartbeat') onMessage(event);
            delay = 1000;
          }
        }
      } catch {
        // Transport failure, timeout or invalid frame. Poll until reconnection.
      } finally {
        controller.abort();
        clearTimeout(watchdog);
        setConnected(false);
        if (!stopped) {
          retry = setTimeout(connect, delay);
          delay = Math.min(delay * 2, 30000);
        }
      }
    }
    connect();
    return () => {
      stopped = true;
      clearTimeout(retry);
      clearTimeout(watchdog);
      controller?.abort();
      setConnected(false);
    };
  }, [path, enabled, onMessage]);
  return { isConnected };
}
