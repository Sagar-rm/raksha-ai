import { useEffect, useRef, useState, useCallback } from 'react';
import { getToken } from '../services/authService';

export function useSSE(url, options = {}) {
  const { onMessage, onError, onOpen, enabled = true } = options;
  const eventSourceRef = useRef(null);
  const [isConnected, setIsConnected] = useState(false);
  const reconnectTimeoutRef = useRef(null);
  const reconnectAttempts = useRef(0);
  const maxReconnectAttempts = 10;
  const processedEventIdsRef = useRef(new Set());

  const connect = useCallback(() => {
    if (!enabled || eventSourceRef.current) return;

    const token = getToken();
    const fullUrl = `${url}${url.includes('?') ? '&' : '?'}token=${encodeURIComponent(token || '')}`;

    try {
      const es = new EventSource(fullUrl);
      eventSourceRef.current = es;

      es.onopen = () => {
        setIsConnected(true);
        reconnectAttempts.current = 0;
        processedEventIdsRef.current.clear();
        onOpen?.();
      };

      es.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          
          // Deduplicate events by ID if available
          const eventId = data.sos_id || data.id || data.type === 'heartbeat' ? `heartbeat-${Date.now()}` : JSON.stringify(data);
          if (processedEventIdsRef.current.has(eventId)) {
            return;
          }
          processedEventIdsRef.current.add(eventId);
          // Keep set size manageable
          if (processedEventIdsRef.current.size > 1000) {
            const first = processedEventIdsRef.current.values().next().value;
            processedEventIdsRef.current.delete(first);
          }
          
          onMessage?.(data);
        } catch (err) {
          console.warn('Failed to parse SSE message:', event.data, err);
        }
      };

      es.onerror = (err) => {
        setIsConnected(false);
        onError?.(err);
        eventSourceRef.current = null;

        // Attempt reconnection with exponential backoff
        if (reconnectAttempts.current < maxReconnectAttempts) {
          reconnectAttempts.current++;
          const delay = Math.min(1000 * 2 ** reconnectAttempts.current, 30000);
          reconnectTimeoutRef.current = setTimeout(connect, delay);
        }
      };
    } catch (err) {
      console.error('Failed to create EventSource:', err);
      onError?.(err);
    }
  }, [url, enabled, onMessage, onError, onOpen]);

  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
      eventSourceRef.current = null;
    }
    setIsConnected(false);
  }, []);

  useEffect(() => {
    if (enabled) {
      connect();
    }
    return () => {
      disconnect();
    };
  }, [enabled, connect, disconnect]);

  return { isConnected, connect, disconnect };
}