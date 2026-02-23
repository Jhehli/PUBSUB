import Database from "better-sqlite3";
import path from "path";

const DB_PATH = path.join(process.cwd(), "forum.db");

let db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!db) {
    db = new Database(DB_PATH);
    db.pragma("journal_mode = WAL");
    db.pragma("foreign_keys = ON");
    initializeDb(db);
  }
  return db;
}

function initializeDb(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT UNIQUE NOT NULL,
      avatar_color TEXT NOT NULL DEFAULT '#6366f1',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS topics (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT,
      created_by TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (created_by) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS subscriptions (
      user_id TEXT NOT NULL,
      topic_id TEXT NOT NULL,
      subscribed_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, topic_id),
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (topic_id) REFERENCES topics(id)
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      topic_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (topic_id) REFERENCES topics(id),
      FOREIGN KEY (user_id) REFERENCES users(id)
    );
  `);
}

// ─── User Operations ───

export function createUser(id: string, username: string, avatarColor: string) {
  const stmt = getDb().prepare(
    "INSERT OR IGNORE INTO users (id, username, avatar_color) VALUES (?, ?, ?)"
  );
  stmt.run(id, username, avatarColor);
  return getUser(id);
}

export function getUser(id: string) {
  return getDb().prepare("SELECT * FROM users WHERE id = ?").get(id) as
    | { id: string; username: string; avatar_color: string; created_at: string }
    | undefined;
}

export function getUserByUsername(username: string) {
  return getDb()
    .prepare("SELECT * FROM users WHERE username = ?")
    .get(username) as
    | { id: string; username: string; avatar_color: string; created_at: string }
    | undefined;
}

// ─── Topic Operations ───

export function createTopic(
  id: string,
  title: string,
  description: string,
  createdBy: string
) {
  const stmt = getDb().prepare(
    "INSERT INTO topics (id, title, description, created_by) VALUES (?, ?, ?, ?)"
  );
  stmt.run(id, title, description, createdBy);
  // Auto-subscribe the creator
  subscribeTopic(createdBy, id);
  return getTopic(id);
}

export function getTopic(id: string) {
  return getDb()
    .prepare(
      `SELECT t.*, u.username as creator_username, u.avatar_color as creator_avatar_color,
      (SELECT COUNT(*) FROM subscriptions WHERE topic_id = t.id) as subscriber_count,
      (SELECT COUNT(*) FROM messages WHERE topic_id = t.id) as message_count
     FROM topics t
     JOIN users u ON t.created_by = u.id
     WHERE t.id = ?`
    )
    .get(id) as Record<string, unknown> | undefined;
}

export function getAllTopics() {
  return getDb()
    .prepare(
      `SELECT t.*, u.username as creator_username, u.avatar_color as creator_avatar_color,
      (SELECT COUNT(*) FROM subscriptions WHERE topic_id = t.id) as subscriber_count,
      (SELECT COUNT(*) FROM messages WHERE topic_id = t.id) as message_count
     FROM topics t
     JOIN users u ON t.created_by = u.id
     ORDER BY t.created_at DESC`
    )
    .all() as Record<string, unknown>[];
}

export function getSubscribedTopics(userId: string) {
  return getDb()
    .prepare(
      `SELECT t.*, u.username as creator_username, u.avatar_color as creator_avatar_color,
      (SELECT COUNT(*) FROM subscriptions WHERE topic_id = t.id) as subscriber_count,
      (SELECT COUNT(*) FROM messages WHERE topic_id = t.id) as message_count
     FROM topics t
     JOIN users u ON t.created_by = u.id
     JOIN subscriptions s ON t.id = s.topic_id
     WHERE s.user_id = ?
     ORDER BY t.created_at DESC`
    )
    .all(userId) as Record<string, unknown>[];
}

// ─── Subscription Operations ───

export function subscribeTopic(userId: string, topicId: string) {
  const stmt = getDb().prepare(
    "INSERT OR IGNORE INTO subscriptions (user_id, topic_id) VALUES (?, ?)"
  );
  stmt.run(userId, topicId);
}

export function unsubscribeTopic(userId: string, topicId: string) {
  const stmt = getDb().prepare(
    "DELETE FROM subscriptions WHERE user_id = ? AND topic_id = ?"
  );
  stmt.run(userId, topicId);
}

export function isSubscribed(userId: string, topicId: string): boolean {
  const row = getDb()
    .prepare(
      "SELECT 1 FROM subscriptions WHERE user_id = ? AND topic_id = ?"
    )
    .get(userId, topicId);
  return !!row;
}

export function getTopicSubscribers(topicId: string) {
  return getDb()
    .prepare(
      `SELECT u.id, u.username, u.avatar_color, s.subscribed_at
     FROM users u
     JOIN subscriptions s ON u.id = s.user_id
     WHERE s.topic_id = ?
     ORDER BY s.subscribed_at ASC`
    )
    .all(topicId) as {
    id: string;
    username: string;
    avatar_color: string;
    subscribed_at: string;
  }[];
}

// ─── Message Operations ───

export function createMessage(
  id: string,
  topicId: string,
  userId: string,
  content: string
) {
  const stmt = getDb().prepare(
    "INSERT INTO messages (id, topic_id, user_id, content) VALUES (?, ?, ?, ?)"
  );
  stmt.run(id, topicId, userId, content);
  return getMessage(id);
}

export function getMessage(id: string) {
  return getDb()
    .prepare(
      `SELECT m.*, u.username as author_username, u.avatar_color as author_avatar_color
     FROM messages m
     JOIN users u ON m.user_id = u.id
     WHERE m.id = ?`
    )
    .get(id) as Record<string, unknown> | undefined;
}

export function getTopicMessages(topicId: string) {
  return getDb()
    .prepare(
      `SELECT m.*, u.username as author_username, u.avatar_color as author_avatar_color
     FROM messages m
     JOIN users u ON m.user_id = u.id
     WHERE m.topic_id = ?
     ORDER BY m.created_at ASC`
    )
    .all(topicId) as Record<string, unknown>[];
}
