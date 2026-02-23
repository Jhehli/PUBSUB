"use client";

import { useState, useEffect, useRef, useCallback } from "react";

// ─── Types ───
interface User {
  id: string;
  username: string;
  avatar_color: string;
  created_at: string;
}

interface Topic {
  id: string;
  title: string;
  description: string;
  created_by: string;
  creator_username: string;
  creator_avatar_color: string;
  subscriber_count: number;
  message_count: number;
  created_at: string;
  is_subscribed: boolean;
}

interface Message {
  id: string;
  topic_id: string;
  user_id: string;
  content: string;
  author_username: string;
  author_avatar_color: string;
  created_at: string;
}

interface Subscriber {
  id: string;
  username: string;
  avatar_color: string;
  subscribed_at: string;
}

interface Notification {
  id: string;
  type: string;
  title: string;
  body: string;
  icon: string;
}

// ─── API Helpers ───
const api = {
  async login(username: string): Promise<User> {
    const res = await fetch("/api/users", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username }),
    });
    const data = await res.json();
    return data.user;
  },

  async getTopics(userId: string): Promise<Topic[]> {
    const res = await fetch("/api/topics", {
      headers: { "x-user-id": userId },
    });
    const data = await res.json();
    return data.topics;
  },

  async getTopic(
    topicId: string,
    userId: string
  ): Promise<{
    topic: Topic;
    messages: Message[];
    subscribers: Subscriber[];
    access_denied: boolean;
  }> {
    const res = await fetch(`/api/topics/${topicId}`, {
      headers: { "x-user-id": userId },
    });
    return res.json();
  },

  async createTopic(
    title: string,
    description: string,
    userId: string
  ): Promise<Topic> {
    const res = await fetch("/api/topics", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-user-id": userId,
      },
      body: JSON.stringify({ title, description }),
    });
    const data = await res.json();
    return data.topic;
  },

  async subscribe(topicId: string, userId: string): Promise<void> {
    await fetch(`/api/topics/${topicId}/subscribe`, {
      method: "POST",
      headers: { "x-user-id": userId },
    });
  },

  async unsubscribe(topicId: string, userId: string): Promise<void> {
    await fetch(`/api/topics/${topicId}/subscribe`, {
      method: "DELETE",
      headers: { "x-user-id": userId },
    });
  },

  async sendMessage(
    topicId: string,
    content: string,
    userId: string
  ): Promise<Message> {
    const res = await fetch(`/api/topics/${topicId}/messages`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-user-id": userId,
      },
      body: JSON.stringify({ content }),
    });
    const data = await res.json();
    return data.message;
  },
};

// ─── Component ───
export default function ForumPage() {
  // Auth state
  const [user, setUser] = useState<User | null>(null);
  const [usernameInput, setUsernameInput] = useState("");
  const [loginLoading, setLoginLoading] = useState(false);

  // Forum state
  const [topics, setTopics] = useState<Topic[]>([]);
  const [selectedTopicId, setSelectedTopicId] = useState<string | null>(null);
  const [topicData, setTopicData] = useState<{
    topic: Topic;
    messages: Message[];
    subscribers: Subscriber[];
    access_denied: boolean;
  } | null>(null);
  const [messageInput, setMessageInput] = useState("");
  const [sidebarTab, setSidebarTab] = useState<"subscribed" | "all">("subscribed");

  // Modal state
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTopicTitle, setNewTopicTitle] = useState("");
  const [newTopicDescription, setNewTopicDescription] = useState("");

  // Notifications
  const [notifications, setNotifications] = useState<Notification[]>([]);

  // Refs
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const eventSourceRef = useRef<EventSource | null>(null);

  // ─── SSE Connection ───
  const connectSSE = useCallback((userId: string) => {
    if (eventSourceRef.current) {
      eventSourceRef.current.close();
    }

    const es = new EventSource(`/api/events?userId=${userId}`);
    eventSourceRef.current = es;

    es.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === "connected") return;

        // Show notification
        const notif = createNotification(data);
        if (notif) {
          setNotifications((prev) => [...prev, notif]);
          setTimeout(() => {
            setNotifications((prev) => prev.filter((n) => n.id !== notif.id));
          }, 4000);
        }

        // If we're viewing the topic that got updated, refresh it
        if (data.type === "new_message") {
          setTopicData((prev) => {
            if (prev && prev.topic.id === data.topicId) {
              const newMessage = data.payload.message as Message;
              // Check if message is already present
              if (prev.messages.some((m) => m.id === newMessage.id)) return prev;
              return {
                ...prev,
                messages: [...prev.messages, newMessage],
              };
            }
            return prev;
          });
        }

        if (data.type === "user_subscribed" || data.type === "user_unsubscribed") {
          // Refresh topic data if viewing this topic
          setTopicData((prev) => {
            if (prev && prev.topic.id === data.topicId) {
              // We'll refetch to get updated subscribers list
              return prev;
            }
            return prev;
          });
          // Refresh topics list
          refreshTopics(userId);
        }
      } catch {
        // Ignore parse errors
      }
    };

    es.onerror = () => {
      // Reconnect after a delay
      setTimeout(() => {
        if (eventSourceRef.current === es) {
          connectSSE(userId);
        }
      }, 3000);
    };
  }, []);

  function createNotification(data: {
    type: string;
    payload: Record<string, unknown>;
  }): Notification | null {
    const id = Math.random().toString(36).slice(2);
    switch (data.type) {
      case "new_message": {
        const msg = data.payload.message as Message;
        return {
          id,
          type: "message",
          title: `New message in ${data.payload.topicTitle}`,
          body: `${msg.author_username}: ${msg.content.slice(0, 80)}${msg.content.length > 80 ? "..." : ""}`,
          icon: "💬",
        };
      }
      case "user_subscribed": {
        const u = data.payload.user as User;
        return {
          id,
          type: "join",
          title: `${u.username} joined`,
          body: `${u.username} subscribed to ${data.payload.topicTitle}`,
          icon: "👋",
        };
      }
      case "user_unsubscribed": {
        const u = data.payload.user as User;
        return {
          id,
          type: "leave",
          title: `${u.username} left`,
          body: `${u.username} unsubscribed from ${data.payload.topicTitle}`,
          icon: "👤",
        };
      }
      default:
        return null;
    }
  }

  // ─── Data Fetching ───
  const refreshTopics = useCallback(
    async (userId: string) => {
      const t = await api.getTopics(userId);
      setTopics(t);
    },
    []
  );

  const refreshTopicData = useCallback(
    async (topicId: string, userId: string) => {
      const data = await api.getTopic(topicId, userId);
      setTopicData(data);
    },
    []
  );

  useEffect(() => {
    if (user) {
      refreshTopics(user.id);
      connectSSE(user.id);
    }
    return () => {
      eventSourceRef.current?.close();
    };
  }, [user, refreshTopics, connectSSE]);

  useEffect(() => {
    if (selectedTopicId && user) {
      refreshTopicData(selectedTopicId, user.id);
      // Polling for subscriber changes
      const interval = setInterval(() => {
        refreshTopicData(selectedTopicId, user.id);
      }, 5000);
      return () => clearInterval(interval);
    } else {
      setTopicData(null);
    }
  }, [selectedTopicId, user, refreshTopicData]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [topicData?.messages]);

  // ─── Handlers ───
  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    if (!usernameInput.trim()) return;
    setLoginLoading(true);
    try {
      const u = await api.login(usernameInput.trim());
      setUser(u);
    } catch {
      alert("Login failed");
    }
    setLoginLoading(false);
  }

  async function handleCreateTopic(e: React.FormEvent) {
    e.preventDefault();
    if (!newTopicTitle.trim() || !user) return;
    await api.createTopic(newTopicTitle.trim(), newTopicDescription.trim(), user.id);
    setNewTopicTitle("");
    setNewTopicDescription("");
    setShowCreateModal(false);
    refreshTopics(user.id);
  }

  async function handleSubscribe(topicId: string) {
    if (!user) return;
    await api.subscribe(topicId, user.id);
    refreshTopics(user.id);
    if (selectedTopicId === topicId) {
      refreshTopicData(topicId, user.id);
    }
    // Reconnect SSE to get notifications for the new topic
    connectSSE(user.id);
  }

  async function handleUnsubscribe(topicId: string) {
    if (!user) return;
    await api.unsubscribe(topicId, user.id);
    refreshTopics(user.id);
    if (selectedTopicId === topicId) {
      refreshTopicData(topicId, user.id);
    }
    connectSSE(user.id);
  }

  async function handleSendMessage(e: React.FormEvent) {
    e.preventDefault();
    if (!messageInput.trim() || !selectedTopicId || !user) return;
    const content = messageInput.trim();
    setMessageInput("");
    const newMsg = await api.sendMessage(selectedTopicId, content, user.id);
    // Append the message locally
    setTopicData((prev) => {
      if (!prev) return prev;
      if (prev.messages.some((m) => m.id === newMsg.id)) return prev;
      return { ...prev, messages: [...prev.messages, newMsg] };
    });
  }

  // ─── Render: Login ───
  if (!user) {
    return (
      <div className="login-screen">
        <div className="login-card">
          <div className="logo">💬</div>
          <h1>PubSub Forum</h1>
          <p>
            A real-time discussion platform powered by the Publish/Subscribe
            pattern. Enter your username to get started.
          </p>
          <form onSubmit={handleLogin}>
            <div className="input-group">
              <label htmlFor="username-input">Username</label>
              <input
                id="username-input"
                className="input"
                type="text"
                placeholder="Choose a username..."
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                autoFocus
                autoComplete="off"
              />
            </div>
            <button
              type="submit"
              className="btn btn-primary btn-full"
              disabled={loginLoading || !usernameInput.trim()}
            >
              {loginLoading ? "Joining..." : "Enter Forum →"}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const subscribedTopics = topics.filter((t) => t.is_subscribed);
  const allTopics = topics;

  // ─── Render: Forum ───
  return (
    <div className="app-container">
      {/* Notifications */}
      <div className="notification-container">
        {notifications.map((n) => (
          <div key={n.id} className="notification-toast">
            <span className="notif-icon">{n.icon}</span>
            <div className="notif-content">
              <div className="notif-title">{n.title}</div>
              <div className="notif-body">{n.body}</div>
            </div>
          </div>
        ))}
      </div>

      {/* Sidebar */}
      <div className="sidebar">
        <div className="sidebar-header">
          <h1>💬 PubSub Forum</h1>
          <div className="subtitle">Real-Time Discussion Platform</div>
        </div>

        <div className="sidebar-content">
          {/* Tab Navigation */}
          <div className="tabs">
            <button
              className={`tab ${sidebarTab === "subscribed" ? "active" : ""}`}
              onClick={() => setSidebarTab("subscribed")}
            >
              My Topics
            </button>
            <button
              className={`tab ${sidebarTab === "all" ? "active" : ""}`}
              onClick={() => {
                setSidebarTab("all");
                setSelectedTopicId(null);
              }}
            >
              Browse All
            </button>
          </div>

          {sidebarTab === "subscribed" && (
            <>
              <button
                className="btn btn-primary btn-full"
                style={{ marginBottom: 16 }}
                onClick={() => setShowCreateModal(true)}
              >
                + Create Topic
              </button>

              <div className="sidebar-section">
                <div className="sidebar-section-title">
                  Subscribed ({subscribedTopics.length})
                </div>
                {subscribedTopics.length === 0 ? (
                  <div
                    style={{
                      padding: "20px",
                      textAlign: "center",
                      color: "var(--text-muted)",
                      fontSize: "13px",
                    }}
                  >
                    No subscriptions yet. Browse topics or create one!
                  </div>
                ) : (
                  subscribedTopics.map((topic) => (
                    <div
                      key={topic.id}
                      className={`topic-item ${selectedTopicId === topic.id ? "active" : ""}`}
                      onClick={() => {
                        setSelectedTopicId(topic.id);
                      }}
                    >
                      <div className="topic-icon">📌</div>
                      <div className="topic-info">
                        <div className="topic-name">{topic.title}</div>
                        <div className="topic-meta">
                          {topic.subscriber_count} members · {topic.message_count}{" "}
                          messages
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}

          {sidebarTab === "all" && (
            <div className="sidebar-section">
              <div className="sidebar-section-title">
                All Topics ({allTopics.length})
              </div>
              {allTopics.map((topic) => (
                <div
                  key={topic.id}
                  className={`topic-item ${selectedTopicId === topic.id ? "active" : ""}`}
                  onClick={() => {
                    setSelectedTopicId(topic.id);
                    setSidebarTab("subscribed");
                  }}
                >
                  <div className="topic-icon">
                    {topic.is_subscribed ? "📌" : "📋"}
                  </div>
                  <div className="topic-info">
                    <div className="topic-name">{topic.title}</div>
                    <div className="topic-meta">
                      {topic.subscriber_count} members ·{" "}
                      {topic.is_subscribed ? (
                        <span style={{ color: "var(--success)" }}>Subscribed</span>
                      ) : (
                        "Not subscribed"
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* User Info */}
        <div className="user-info">
          <div
            className="user-avatar"
            style={{ background: user.avatar_color }}
          >
            {user.username[0].toUpperCase()}
          </div>
          <span className="user-name">{user.username}</span>
          <button
            className="btn btn-ghost btn-sm"
            onClick={() => {
              eventSourceRef.current?.close();
              setUser(null);
              setSelectedTopicId(null);
              setTopicData(null);
              setTopics([]);
            }}
            title="Log out"
          >
            ↩
          </button>
        </div>
      </div>

      {/* Main Content */}
      <div className="main-content">
        {!selectedTopicId ? (
          /* Browse / Empty State */
          sidebarTab === "all" ? (
            <div className="browse-topics">
              <h2>Browse All Topics</h2>
              <p className="browse-subtitle">
                Explore topics created by the community. Subscribe to join the
                conversation.
              </p>
              {allTopics.length === 0 ? (
                <div className="empty-state" style={{ height: "auto", paddingTop: 80 }}>
                  <div className="empty-icon">🏗️</div>
                  <h3>No topics yet</h3>
                  <p>Be the first to create a topic!</p>
                </div>
              ) : (
                <div className="topics-grid">
                  {allTopics.map((topic, i) => (
                    <div
                      key={topic.id}
                      className="topic-card"
                      style={{ animationDelay: `${i * 0.05}s` }}
                      onClick={() => {
                        setSelectedTopicId(topic.id);
                        setSidebarTab("subscribed");
                      }}
                    >
                      <div className="card-header">
                        <div className="card-icon">💬</div>
                        <div>
                          <div className="card-title">{topic.title}</div>
                          <div className="card-creator">
                            by {topic.creator_username}
                          </div>
                        </div>
                      </div>
                      {topic.description && (
                        <div className="card-description">
                          {topic.description}
                        </div>
                      )}
                      <div className="card-footer">
                        <div className="card-stats">
                          <span className="stat">
                            👥 {topic.subscriber_count}
                          </span>
                          <span className="stat">
                            💬 {topic.message_count}
                          </span>
                        </div>
                        {topic.is_subscribed ? (
                          <span className="badge badge-subscribed">
                            ✓ Subscribed
                          </span>
                        ) : (
                          <span className="badge badge-not-subscribed">
                            Not subscribed
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <div className="empty-state">
              <div className="empty-icon">💬</div>
              <h3>Welcome to PubSub Forum</h3>
              <p>
                Select a topic from your subscriptions, or browse all topics to
                find something interesting.
              </p>
              <button
                className="btn btn-primary"
                style={{ marginTop: 20 }}
                onClick={() => setShowCreateModal(true)}
              >
                + Create a Topic
              </button>
            </div>
          )
        ) : topicData ? (
          /* Topic View */
          topicData.access_denied ? (
            /* Access Denied */
            <div className="access-denied">
              <div className="lock-icon">🔒</div>
              <h3>{topicData.topic.title}</h3>
              <p>
                {topicData.topic.description ||
                  "You need to subscribe to this topic to view its content and messages."}
              </p>
              <div style={{ display: "flex", gap: 12 }}>
                <button
                  className="btn btn-success"
                  onClick={() => handleSubscribe(topicData.topic.id)}
                >
                  Subscribe to Join
                </button>
                <button
                  className="btn btn-secondary"
                  onClick={() => setSelectedTopicId(null)}
                >
                  Go Back
                </button>
              </div>
              <div
                style={{
                  marginTop: 16,
                  fontSize: "13px",
                  color: "var(--text-muted)",
                }}
              >
                Created by {topicData.topic.creator_username} ·{" "}
                {topicData.topic.subscriber_count} subscribers ·{" "}
                {topicData.topic.message_count} messages
              </div>
            </div>
          ) : (
            /* Subscribed View */
            <>
              <div className="topic-header">
                <div className="topic-header-info">
                  <h2>📌 {topicData.topic.title}</h2>
                  {topicData.topic.description && (
                    <div className="topic-description">
                      {topicData.topic.description}
                    </div>
                  )}
                </div>
                <div className="topic-header-actions">
                  <button
                    className="btn btn-danger btn-sm"
                    onClick={() => handleUnsubscribe(topicData.topic.id)}
                  >
                    Unsubscribe
                  </button>
                </div>
              </div>

              <div style={{ display: "flex", flex: 1, overflow: "hidden" }}>
                {/* Messages Area */}
                <div
                  style={{
                    flex: 1,
                    display: "flex",
                    flexDirection: "column",
                    overflow: "hidden",
                  }}
                >
                  <div className="messages-container">
                    {topicData.messages.length === 0 ? (
                      <div
                        className="empty-state"
                        style={{ height: "auto", paddingTop: 60 }}
                      >
                        <div className="empty-icon">🎉</div>
                        <h3>Start the conversation</h3>
                        <p>Be the first to write a message in this topic!</p>
                      </div>
                    ) : (
                      topicData.messages.map((msg) => (
                        <div key={msg.id} className="message">
                          <div
                            className="message-avatar"
                            style={{
                              background: msg.author_avatar_color,
                            }}
                          >
                            {msg.author_username[0].toUpperCase()}
                          </div>
                          <div className="message-body">
                            <div className="message-header">
                              <span className="message-author">
                                {msg.author_username}
                              </span>
                              <span className="message-time">
                                {new Date(msg.created_at + "Z").toLocaleString()}
                              </span>
                            </div>
                            <div className="message-content">{msg.content}</div>
                          </div>
                        </div>
                      ))
                    )}
                    <div ref={messagesEndRef} />
                  </div>

                  {/* Message Input */}
                  <div className="message-input-container">
                    <form
                      onSubmit={handleSendMessage}
                      className="message-input-wrapper"
                    >
                      <input
                        className="input"
                        placeholder={`Message #${topicData.topic.title}...`}
                        value={messageInput}
                        onChange={(e) => setMessageInput(e.target.value)}
                        autoComplete="off"
                      />
                      <button
                        type="submit"
                        className="btn btn-primary"
                        disabled={!messageInput.trim()}
                      >
                        Send
                      </button>
                    </form>
                  </div>
                </div>

                {/* Subscribers Panel */}
                <div className="subscribers-panel">
                  <div className="subscribers-header">
                    <h3>
                      Members — {topicData.subscribers.length}
                    </h3>
                  </div>
                  <div className="subscribers-list">
                    {topicData.subscribers.map((sub) => (
                      <div key={sub.id} className="subscriber-item">
                        <div
                          className="subscriber-avatar"
                          style={{ background: sub.avatar_color }}
                        >
                          {sub.username[0].toUpperCase()}
                        </div>
                        <span className="subscriber-name">
                          {sub.username}
                          {sub.id === user.id && (
                            <span
                              style={{
                                color: "var(--text-muted)",
                                fontSize: "11px",
                                marginLeft: 4,
                              }}
                            >
                              (you)
                            </span>
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </>
          )
        ) : (
          /* Loading */
          <div className="empty-state">
            <div className="empty-icon" style={{ animation: "pulse 1.5s infinite" }}>
              ⏳
            </div>
            <h3>Loading...</h3>
          </div>
        )}
      </div>

      {/* Create Topic Modal */}
      {showCreateModal && (
        <div
          className="modal-overlay"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowCreateModal(false);
          }}
        >
          <div className="modal">
            <h2>Create New Topic</h2>
            <form onSubmit={handleCreateTopic}>
              <div className="input-group">
                <label htmlFor="topic-title">Topic Title</label>
                <input
                  id="topic-title"
                  className="input"
                  type="text"
                  placeholder="e.g., General Discussion"
                  value={newTopicTitle}
                  onChange={(e) => setNewTopicTitle(e.target.value)}
                  autoFocus
                  autoComplete="off"
                />
              </div>
              <div className="input-group">
                <label htmlFor="topic-description">
                  Description (optional)
                </label>
                <textarea
                  id="topic-description"
                  className="input"
                  placeholder="What is this topic about?"
                  value={newTopicDescription}
                  onChange={(e) => setNewTopicDescription(e.target.value)}
                />
              </div>
              <div className="modal-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowCreateModal(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={!newTopicTitle.trim()}
                >
                  Create Topic
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
