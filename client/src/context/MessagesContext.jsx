import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from './AuthContext';
import { fetchMessageSummary } from '../api/messages';

const EMPTY_UNREAD = { chat: 0, notifications: 0, total: 0 };
const TOAST_DURATION = 6000;
let toastSeq = 0;

const MessagesContext = createContext(null);

export function MessagesProvider({ children }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [unread, setUnread] = useState(EMPTY_UNREAD);
  const [lastEvent, setLastEvent] = useState(null);
  const [toasts, setToasts] = useState([]);
  const socketRef = useRef(null);

  const dismissToast = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
  }, []);

  const showToast = useCallback(
    (message) => {
      const id = ++toastSeq;
      setToasts((current) => [...current.slice(-2), { id, message }]);
      setTimeout(() => dismissToast(id), TOAST_DURATION);
    },
    [dismissToast]
  );

  const openMessage = useCallback(
    (message) => {
      if (message.type === 'ORDER' && message.order_id) {
        navigate(
          user?.role === 'organizer'
            ? `/organizer/orders/${message.order_id}`
            : `/orders/${message.order_id}`
        );
        return;
      }
      if (message.sender_id) {
        navigate(`/messages/${message.sender_id}`);
      }
    },
    [navigate, user]
  );

  const refreshSummary = useCallback(() => {
    if (!localStorage.getItem('token')) {
      return Promise.resolve();
    }
    return fetchMessageSummary()
      .then(setUnread)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!user) {
      setUnread(EMPTY_UNREAD);
      setLastEvent(null);
      return undefined;
    }

    refreshSummary();

    let closed = false;
    let retry = null;
    let socket = null;

    // Reconnects after drops; the token is read from storage so a fresh login just works
    const connect = () => {
      const token = localStorage.getItem('token');
      if (!token || closed) {
        return;
      }
      const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws';
      socket = new WebSocket(`${protocol}://${window.location.host}/ws?token=${encodeURIComponent(token)}`);
      socketRef.current = socket;
      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.type === 'message') {
            if (data.unread) {
              setUnread(data.unread);
            }
            setLastEvent(data.message);
            showToast(data.message);
          }
        } catch {
          // Ignore payloads that are not ours
        }
      };
      socket.onclose = () => {
        socketRef.current = null;
        if (!closed) {
          retry = setTimeout(connect, 3000);
        }
      };
    };

    connect();

    return () => {
      closed = true;
      clearTimeout(retry);
      socket?.close();
    };
  }, [user, refreshSummary, showToast]);

  const value = useMemo(
    () => ({ unread, lastEvent, refreshSummary, applyUnread: setUnread }),
    [unread, lastEvent, refreshSummary]
  );

  return (
    <MessagesContext.Provider value={value}>
      {children}
      <div className="toast-stack">
        {toasts.map(({ id, message }) => (
          <div
            key={id}
            className={`toast${message.type === 'ORDER' ? ' is-order' : ''}`}
            role="status"
            onClick={() => {
              openMessage(message);
              dismissToast(id);
            }}
          >
            <div className="toast-head">
              <strong>{message.title || 'New message'}</strong>
              <button
                type="button"
                aria-label="Dismiss"
                onClick={(event) => {
                  event.stopPropagation();
                  dismissToast(id);
                }}
              >
                ×
              </button>
            </div>
            <p>{message.content}</p>
          </div>
        ))}
      </div>
    </MessagesContext.Provider>
  );
}

export function useMessages() {
  return useContext(MessagesContext);
}