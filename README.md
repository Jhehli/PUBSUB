# 💬 PubSub Forum — Real-Time Discussion Platform

A modern forum application built with **Next.js** and **TypeScript** that implements the **Publish/Subscribe (Pub/Sub)** pattern for real-time notifications. Users can create topics, subscribe to discussions, and exchange messages with instant updates.

## ✨ Features

### Core Features
- **User Authentication** — Simple username-based auth (each browser tab = one user session)
- **Topic Management** — Create, browse, subscribe/unsubscribe to topics
- **Real-Time Messaging** — Send and receive messages in real-time via Server-Sent Events (SSE)
- **Pub/Sub Notifications** — All subscribers receive instant toast notifications when:
  - A new message is posted in a subscribed topic
  - A user joins or leaves a subscribed topic
- **Access Control** — All topics are visible, but only subscribers can view messages and write

### UI Features
- **Dark Theme** — Premium dark UI with glassmorphism effects
- **Responsive Layout** — Sidebar + main content + members panel
- **Animated Notifications** — Slide-in toast notifications for real-time events
- **Browse Mode** — Grid view of all available topics with metadata
- **Members Panel** — See who's subscribed to the current topic

## 🏗️ Architecture

### Tech Stack
- **Frontend**: Next.js 16 (App Router), React, TypeScript
- **Backend**: Next.js API Routes
- **Database**: SQLite via `better-sqlite3` (persistent storage)
- **Real-Time**: Server-Sent Events (SSE) + in-memory Pub/Sub manager

### Key Components

```
src/
├── app/
│   ├── api/
│   │   ├── events/         # SSE endpoint for real-time notifications
│   │   ├── topics/         # CRUD for topics + subscribe/unsubscribe + messages
│   │   └── users/          # User registration/login
│   ├── globals.css         # Complete design system
│   ├── layout.tsx          # Root layout with SEO metadata
│   └── page.tsx            # Main forum UI (client component)
└── lib/
    ├── db.ts               # SQLite database layer (schema + queries)
    └── pubsub.ts           # In-memory Pub/Sub manager for real-time events
```

### Database Schema (SQLite)
- **users** — id, username, avatar_color, created_at
- **topics** — id, title, description, created_by (FK → users), created_at
- **subscriptions** — user_id (FK → users), topic_id (FK → topics), subscribed_at
- **messages** — id, topic_id (FK → topics), user_id (FK → users), content, created_at

### Pub/Sub Pattern
The application implements a classic Publish/Subscribe architecture:

1. **Publisher**: When a user sends a message or subscribes/unsubscribes, the API publishes an event to the `PubSubManager`
2. **PubSubManager**: Maintains a registry of listeners per topic and per user. Distributes events to all matching listeners
3. **Subscriber**: Each connected client has an SSE connection that registers listeners with the PubSubManager. Events are pushed to the client in real-time

```
User A sends message → API Route → PubSubManager.notifyTopicSubscribers()
                                         ↓
                    ┌────────────────────────────────────────┐
                    │   For each subscriber (B, C, D...):    │
                    │   Push event via SSE stream             │
                    └────────────────────────────────────────┘
                          ↓              ↓              ↓
                       User B         User C         User D
                    (toast notif)  (toast notif)  (toast notif)
```

## 🚀 Getting Started

### Prerequisites
- Node.js 18+ installed

### Installation

```bash
# Clone the repository
git clone <repository-url>
cd PUBSUB

# Install dependencies
npm install

# Start the development server
npm run dev
```

The application will be available at **http://localhost:3000**.

### Testing Real-Time Features

1. Open **two browser tabs** (or windows) at `http://localhost:3000`
2. In Tab 1, log in as `alice`
3. In Tab 2, log in as `bob`
4. In Tab 1 (alice), create a topic "General Discussion"
5. In Tab 2 (bob), go to "Browse All" → click "General Discussion" → Subscribe
6. Now both users can exchange messages in real-time!
7. When alice sends a message, bob will see a toast notification — and vice versa

## 📁 Project Structure

```
PUBSUB/
├── src/
│   ├── app/                    # Next.js App Router
│   │   ├── api/                # REST API + SSE endpoints
│   │   │   ├── events/route.ts # Real-time SSE stream
│   │   │   ├── topics/         # Topics CRUD + subscribe + messages
│   │   │   └── users/route.ts  # User registration
│   │   ├── globals.css         # Complete CSS design system
│   │   ├── layout.tsx          # Root layout
│   │   └── page.tsx            # Main forum page
│   └── lib/
│       ├── db.ts               # Database layer (SQLite)
│       └── pubsub.ts           # Pub/Sub event manager
├── next.config.ts              # Next.js configuration
├── package.json                # Dependencies
├── tsconfig.json               # TypeScript config
└── README.md                   # This file
```

## 🔑 Key Design Decisions

1. **SQLite for Persistence** — Chosen for simplicity (no external DB needed). The database file is created automatically on first run.
2. **SSE over WebSockets** — Server-Sent Events are simpler to implement with Next.js API routes and sufficient for one-way server→client notifications.
3. **In-Memory Pub/Sub** — The event distribution happens in-memory for low latency. This means notifications work within a single server instance. For production, you'd swap in Redis Pub/Sub.
4. **Session-per-Tab** — Each browser tab acts as a separate user session (stored in React state). This makes it easy to test multi-user scenarios.

## 📝 License

MIT
