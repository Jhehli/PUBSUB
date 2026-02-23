/**
 * In-memory Pub/Sub system for real-time notifications.
 * Uses Server-Sent Events (SSE) to push updates to connected clients.
 */

type Listener = (data: PubSubEvent) => void;

export interface PubSubEvent {
    type:
    | "new_message"
    | "user_subscribed"
    | "user_unsubscribed"
    | "topic_created";
    topicId: string;
    payload: Record<string, unknown>;
}

class PubSubManager {
    // Map of topicId -> Set of listeners
    private topicListeners: Map<string, Set<Listener>> = new Map();
    // Map of userId -> Set of listeners (for global user notifications)
    private userListeners: Map<string, Set<Listener>> = new Map();

    /**
     * Subscribe a listener to a specific topic
     */
    subscribeToTopic(topicId: string, listener: Listener): () => void {
        if (!this.topicListeners.has(topicId)) {
            this.topicListeners.set(topicId, new Set());
        }
        this.topicListeners.get(topicId)!.add(listener);

        // Return unsubscribe function
        return () => {
            const listeners = this.topicListeners.get(topicId);
            if (listeners) {
                listeners.delete(listener);
                if (listeners.size === 0) {
                    this.topicListeners.delete(topicId);
                }
            }
        };
    }

    /**
     * Subscribe a listener for a specific user (global notifications)
     */
    subscribeToUser(userId: string, listener: Listener): () => void {
        if (!this.userListeners.has(userId)) {
            this.userListeners.set(userId, new Set());
        }
        this.userListeners.get(userId)!.add(listener);

        return () => {
            const listeners = this.userListeners.get(userId);
            if (listeners) {
                listeners.delete(listener);
                if (listeners.size === 0) {
                    this.userListeners.delete(userId);
                }
            }
        };
    }

    /**
     * Publish an event to all listeners of a topic
     */
    publishToTopic(topicId: string, event: PubSubEvent) {
        const listeners = this.topicListeners.get(topicId);
        if (listeners) {
            listeners.forEach((listener) => {
                try {
                    listener(event);
                } catch (e) {
                    console.error("Error in topic listener:", e);
                }
            });
        }
    }

    /**
     * Publish an event to a specific user
     */
    publishToUser(userId: string, event: PubSubEvent) {
        const listeners = this.userListeners.get(userId);
        if (listeners) {
            listeners.forEach((listener) => {
                try {
                    listener(event);
                } catch (e) {
                    console.error("Error in user listener:", e);
                }
            });
        }
    }

    /**
     * Notify all subscribers of a topic about a new event
     */
    notifyTopicSubscribers(
        subscriberIds: string[],
        event: PubSubEvent,
        excludeUserId?: string
    ) {
        subscriberIds.forEach((userId) => {
            if (userId !== excludeUserId) {
                this.publishToUser(userId, event);
            }
        });
        // Also publish to the topic channel itself
        this.publishToTopic(event.topicId, event);
    }
}

// Singleton — survives hot reloads in dev
const globalForPubSub = globalThis as unknown as {
    pubsub: PubSubManager | undefined;
};

export const pubsub = globalForPubSub.pubsub ?? new PubSubManager();
globalForPubSub.pubsub = pubsub;
