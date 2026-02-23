import { NextRequest, NextResponse } from "next/server";
import {
    subscribeTopic,
    unsubscribeTopic,
    isSubscribed,
    getTopicSubscribers,
    getUser,
    getTopic,
} from "@/lib/db";
import { pubsub } from "@/lib/pubsub";

// POST /api/topics/[topicId]/subscribe – Subscribe to a topic
export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ topicId: string }> }
) {
    try {
        const { topicId } = await params;
        const userId = request.headers.get("x-user-id");
        if (!userId) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const topic = getTopic(topicId);
        if (!topic) {
            return NextResponse.json({ error: "Topic not found" }, { status: 404 });
        }

        if (isSubscribed(userId, topicId)) {
            return NextResponse.json({ message: "Already subscribed" });
        }

        subscribeTopic(userId, topicId);
        const user = getUser(userId);

        // Notify all existing subscribers that a new user joined
        const subscribers = getTopicSubscribers(topicId);
        const subscriberIds = subscribers.map((s) => s.id);
        pubsub.notifyTopicSubscribers(
            subscriberIds,
            {
                type: "user_subscribed",
                topicId,
                payload: {
                    user: user,
                    topicTitle: topic.title,
                },
            },
            userId
        );

        return NextResponse.json({ message: "Subscribed successfully" });
    } catch (error) {
        console.error("Error subscribing:", error);
        return NextResponse.json(
            { error: "Failed to subscribe" },
            { status: 500 }
        );
    }
}

// DELETE /api/topics/[topicId]/subscribe – Unsubscribe from a topic
export async function DELETE(
    request: NextRequest,
    { params }: { params: Promise<{ topicId: string }> }
) {
    try {
        const { topicId } = await params;
        const userId = request.headers.get("x-user-id");
        if (!userId) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        unsubscribeTopic(userId, topicId);
        const user = getUser(userId);

        // Notify remaining subscribers
        const subscribers = getTopicSubscribers(topicId);
        const subscriberIds = subscribers.map((s) => s.id);
        pubsub.notifyTopicSubscribers(subscriberIds, {
            type: "user_unsubscribed",
            topicId,
            payload: {
                user: user,
                topicTitle: (getTopic(topicId) as Record<string, unknown>)?.title || "Unknown",
            },
        });

        return NextResponse.json({ message: "Unsubscribed successfully" });
    } catch (error) {
        console.error("Error unsubscribing:", error);
        return NextResponse.json(
            { error: "Failed to unsubscribe" },
            { status: 500 }
        );
    }
}
