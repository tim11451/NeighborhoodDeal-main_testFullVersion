import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  fetchConversations,
  fetchNotifications,
  fetchThread,
  markNotificationsRead,
  markThreadRead,
  sendMessage,
} from '../api/messages';
import { useAuth } from '../context/AuthContext';
import { useMessages } from '../context/MessagesContext';
import { formatDate } from '../utils/format';

const PAGE_SIZE = 20;
const ROLE_LABELS = { organizer: 'Organizer', consumer: 'Consumer' };

function Avatar({ name, avatar }) {
  return (
    <span className="conversation-avatar">
      {avatar ? <img src={avatar} alt="" /> : (name ?? '?').slice(0, 1).toUpperCase()}
    </span>
  );
}

export default function MessagesPage() {
  const { peerId } = useParams();
  const [searchParams] = useSearchParams();
  const { user } = useAuth();
  const { unread, lastEvent, applyUnread } = useMessages();

  const [tab, setTab] = useState('conversations');
  const [conversations, setConversations] = useState([]);
  const [notifications, setNotifications] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [thread, setThread] = useState(null);
  const [threadLoading, setThreadLoading] = useState(true);
  const [threadError, setThreadError] = useState('');
  const [sendError, setSendError] = useState('');
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const scrollerRef = useRef(null);

  const orderContext = Number(searchParams.get('order')) || null;
  const orderPath = (id) => (user?.role === 'organizer' ? `/organizer/orders/${id}` : `/orders/${id}`);

  const loadInbox = useCallback(() => {
    setError('');
    return Promise.all([fetchConversations(), fetchNotifications({ page })])
      .then(([list, notes]) => {
        setConversations(list);
        setNotifications(notes);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoading(false));
  }, [page]);

  useEffect(() => {
    if (!peerId) {
      loadInbox();
    }
  }, [loadInbox, peerId, lastEvent]);

  // A message arriving from the peer while the thread is open keeps it live and read
  const threadEvent = lastEvent?.type === 'CHAT' && String(lastEvent.sender_id) === String(peerId) ? lastEvent.id : 0;

  useEffect(() => {
    if (!peerId) {
      setThread(null);
      setDraft('');
      setThreadLoading(false);
      return undefined;
    }
    let active = true;
    setThreadLoading(true);
    setThreadError('');
    fetchThread(peerId)
      .then((data) => {
        if (!active) {
          return null;
        }
        setThread(data);
        return markThreadRead(peerId).then(applyUnread);
      })
      .catch((err) => {
        if (active) {
          setThreadError(err.message);
        }
      })
      .finally(() => {
        if (active) {
          setThreadLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, [peerId, threadEvent, applyUnread]);

  useEffect(() => {
    if (scrollerRef.current) {
      scrollerRef.current.scrollTop = scrollerRef.current.scrollHeight;
    }
  }, [thread?.messages.length, peerId]);

  // Sitting on the updates tab means the notifications have been seen
  useEffect(() => {
    if (peerId || tab !== 'updates' || !lastEvent?.id) {
      return;
    }
    markNotificationsRead().then(applyUnread).catch(() => {});
  }, [lastEvent, peerId, tab, applyUnread]);

  const openUpdates = () => {
    setTab('updates');
    setPage(1);
    setNotifications((current) =>
      current ? { ...current, items: current.items.map((item) => ({ ...item, is_read: 1 })) } : current
    );
    markNotificationsRead().then(applyUnread).catch(() => {});
  };

  const handleSend = async (event) => {
    event.preventDefault();
    const content = draft.trim();
    if (!content || !peerId) {
      return;
    }
    setSendError('');
    setSending(true);
    try {
      const message = await sendMessage({
        recipient_id: Number(peerId),
        content,
        order_id: orderContext ?? undefined,
      });
      setThread((current) => (current ? { ...current, messages: [...current.messages, message] } : current));
      setDraft('');
    } catch (err) {
      setSendError(err.message);
    } finally {
      setSending(false);
    }
  };

  if (peerId) {
    return (
      <section className="content messages-page">
        <Link to="/messages" className="back">
          ← Back to messages
        </Link>
        {threadLoading ? (
          <div className="empty">
            <div className="empty-mark loading-mark" aria-hidden="true" />
            <h2>Loading conversation</h2>
            <p>Fetching your messages.</p>
          </div>
        ) : threadError ? (
          <div className="empty">
            <div className="empty-mark error-mark" aria-hidden="true" />
            <h2>Could not load this conversation</h2>
            <p>{threadError}</p>
          </div>
        ) : thread ? (
          <article className="thread">
            <header className="thread-head">
              <Avatar name={thread.peer.name} avatar={thread.peer.avatar} />
              <div>
                <h2>{thread.peer.name}</h2>
                <small>{ROLE_LABELS[thread.peer.role] ?? thread.peer.role}</small>
              </div>
              {orderContext && (
                <Link className="thread-order" to={orderPath(orderContext)}>
                  About order #{orderContext}
                </Link>
              )}
            </header>
            <div className="thread-messages" ref={scrollerRef}>
              {thread.messages.length === 0 && (
                <p className="thread-empty">
                  No messages yet. Say hello to start the conversation.
                </p>
              )}
              {thread.messages.map((message) => (
                <div className={`bubble${message.sender_id === user?.id ? ' is-mine' : ''}`} key={message.id}>
                  {message.order_id ? (
                    <Link className="bubble-order" to={orderPath(message.order_id)}>
                      Order #{message.order_id}
                    </Link>
                  ) : null}
                  <p>{message.content}</p>
                  <time>{formatDate(message.created_at)}</time>
                </div>
              ))}
            </div>
            {sendError && <p className="form-error">{sendError}</p>}
            <form className="thread-composer" onSubmit={handleSend}>
              <textarea
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Write a message…"
                maxLength={2000}
                rows={2}
              />
              <button type="submit" disabled={sending || !draft.trim()}>
                {sending ? 'Sending…' : 'Send'}
              </button>
            </form>
          </article>
        ) : null}
      </section>
    );
  }

  const totalPages = notifications ? Math.max(1, Math.ceil(notifications.total / PAGE_SIZE)) : 1;

  return (
    <section className="content messages-page">
      <div className="section-title">
        <div>
          <p>Mailbox</p>
          <h1>Messages</h1>
        </div>
        {!loading && !error && unread.total > 0 && <span>{unread.total} unread</span>}
      </div>

      <div className="message-tabs">
        <button
          type="button"
          className={tab === 'conversations' ? 'selected' : ''}
          onClick={() => setTab('conversations')}
        >
          Conversations
        </button>
        <button type="button" className={tab === 'updates' ? 'selected' : ''} onClick={openUpdates}>
          Order updates
          {unread.notifications > 0 && <em className="tab-badge">{unread.notifications}</em>}
        </button>
      </div>

      {loading ? (
        <div className="empty">
          <div className="empty-mark loading-mark" aria-hidden="true" />
          <h2>Loading messages</h2>
          <p>Fetching your mailbox.</p>
        </div>
      ) : error ? (
        <div className="empty">
          <div className="empty-mark error-mark" aria-hidden="true" />
          <h2>Could not load your messages</h2>
          <p>{error}</p>
        </div>
      ) : tab === 'conversations' ? (
        conversations.length === 0 ? (
          <div className="empty">
            <div className="empty-mark order-mark" aria-hidden="true" />
            <h2>No conversations yet</h2>
            <p>Message an organizer from a group buy or an order to start one.</p>
          </div>
        ) : (
          <div className="inbox">
            {conversations.map((conversation) => (
              <Link
                key={conversation.peer_id}
                to={`/messages/${conversation.peer_id}`}
                className={`conversation${conversation.unread > 0 ? ' is-unread' : ''}`}
              >
                <Avatar name={conversation.peer_name} avatar={conversation.peer_avatar} />
                <span className="conversation-main">
                  <b>
                    {conversation.peer_name}
                    <small>{ROLE_LABELS[conversation.peer_role] ?? conversation.peer_role}</small>
                  </b>
                  <p>
                    {conversation.last_sender_id === user?.id ? 'You: ' : ''}
                    {conversation.last_content}
                  </p>
                </span>
                <span className="conversation-meta">
                  <time>{formatDate(conversation.last_at)}</time>
                  {conversation.unread > 0 && <em className="unread-pill">{conversation.unread}</em>}
                </span>
              </Link>
            ))}
          </div>
        )
      ) : !notifications || notifications.items.length === 0 ? (
        <div className="empty">
          <div className="empty-mark order-mark" aria-hidden="true" />
          <h2>No order updates yet</h2>
          <p>Order changes and group-buy results will land here.</p>
        </div>
      ) : (
        <>
          <div className="inbox">
            {notifications.items.map((notification) => {
              const content = (
                <>
                  <div>
                    <b>{notification.title}</b>
                  </div>
                  <p>{notification.content}</p>
                  <time>{formatDate(notification.created_at)}</time>
                </>
              );
              return notification.order_id ? (
                <Link
                  key={notification.id}
                  to={orderPath(notification.order_id)}
                  className={`notification${notification.is_read ? '' : ' is-unread'}`}
                >
                  {content}
                </Link>
              ) : (
                <div
                  key={notification.id}
                  className={`notification${notification.is_read ? '' : ' is-unread'}`}
                >
                  {content}
                </div>
              );
            })}
          </div>
          {totalPages > 1 && (
            <div className="pager">
              <button type="button" disabled={page <= 1} onClick={() => setPage(page - 1)}>
                ← Prev
              </button>
              <span>
                Page {page} / {totalPages}
              </span>
              <button type="button" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>
                Next →
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}