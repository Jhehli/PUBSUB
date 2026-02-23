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
    private topicListeners: Map<string, Set<Listener>> = new Map();
    private userListeners: Map<string, Set<Listener>> = new Map();

    subscribeToTopic(topicId: string, listener: Listener): () => void {
        if (!this.topicListeners.has(topicId)) {
            this.topicListeners.set(topicId, new Set());
        }
        this.topicListeners.get(topicId)!.add(listener);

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
    }
}

const globalForPubSub = globalThis as unknown as {
    pubsub: PubSubManager | undefined;
};

export const pubsub = globalForPubSub.pubsub ?? new PubSubManager();
globalForPubSub.pubsub = pubsub;
