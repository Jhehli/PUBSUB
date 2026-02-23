import { NextRequest, NextResponse } from "next/server";
import {
    getTopic,
    isSubscribed,
    getTopicMessages,
    getTopicSubscribers,
} from "@/lib/db";

// GET /api/topics/[topicId] – Get topic details, messages, and subscribers
export async function GET(
    request: NextRequest,
    { params }: { params: Promise<{ topicId: string }> }
) {
    try {
        const { topicId } = await params;
        const userId = request.headers.get("x-user-id");

        const topic = getTopic(topicId);
        if (!topic) {
            return NextResponse.json({ error: "Topic not found" }, { status: 404 });
        }

        const subscribed = userId ? isSubscribed(userId, topicId) : false;

        // Everyone can see the topic info, but only subscribers can see content
        if (!subscribed) {
            return NextResponse.json({
                topic: {
                    ...topic,
                    is_subscribed: false,
                },
                messages: [],
                subscribers: [],
                access_denied: true,
            });
        }

        const messages = getTopicMessages(topicId);
        const subscribers = getTopicSubscribers(topicId);

        return NextResponse.json({
            topic: {
                ...topic,
                is_subscribed: true,
            },
            messages,
            subscribers,
            access_denied: false,
        });
    } catch (error) {
        console.error("Error fetching topic:", error);
        return NextResponse.json(
            { error: "Failed to fetch topic" },
            { status: 500 }
        );
    }
}
