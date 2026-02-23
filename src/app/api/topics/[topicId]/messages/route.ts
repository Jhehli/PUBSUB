import { NextRequest, NextResponse } from "next/server";
import {
    createMessage,
    isSubscribed,
    getTopicSubscribers,
    getMessage,
    getTopic,
} from "@/lib/db";
import { pubsub } from "@/lib/pubsub";
import { v4 as uuidv4 } from "uuid";

// POST /api/topics/[topicId]/messages – Post a message to a topic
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

        // Only subscribers can write
        if (!isSubscribed(userId, topicId)) {
            return NextResponse.json(
                { error: "You must be subscribed to send messages" },
                { status: 403 }
            );
        }

        const { content } = await request.json();
        if (!content || typeof content !== "string" || content.trim().length === 0) {
            return NextResponse.json(
                { error: "Message content is required" },
                { status: 400 }
            );
        }

        const messageId = uuidv4();
        createMessage(messageId, topicId, userId, content.trim());
        const message = getMessage(messageId);
        const topic = getTopic(topicId);

        // Notify all subscribers about the new message
        const subscribers = getTopicSubscribers(topicId);
        const subscriberIds = subscribers.map((s) => s.id);
        pubsub.notifyTopicSubscribers(
            subscriberIds,
            {
                type: "new_message",
                topicId,
                payload: {
                    message,
                    topicTitle: (topic as Record<string, unknown>)?.title || "Unknown",
                },
            },
            userId // exclude the sender from notification
        );

        return NextResponse.json({ message }, { status: 201 });
    } catch (error) {
        console.error("Error creating message:", error);
        return NextResponse.json(
            { error: "Failed to create message" },
            { status: 500 }
        );
    }
}
