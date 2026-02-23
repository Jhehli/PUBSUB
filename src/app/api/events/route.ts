import { NextRequest } from "next/server";
import { pubsub, PubSubEvent } from "@/lib/pubsub";
import { getSubscribedTopics } from "@/lib/db";

// GET /api/events?userId=... – SSE stream for real-time notifications
export async function GET(request: NextRequest) {
    const userId = request.nextUrl.searchParams.get("userId");

    if (!userId) {
        return new Response("userId is required", { status: 400 });
    }

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
        start(controller) {
            // Send initial keep-alive
            controller.enqueue(
                encoder.encode(`data: ${JSON.stringify({ type: "connected" })}\n\n`)
            );

            // Subscribe to user-level events
            const unsubUser = pubsub.subscribeToUser(userId, (event: PubSubEvent) => {
                try {
                    controller.enqueue(
                        encoder.encode(`data: ${JSON.stringify(event)}\n\n`)
                    );
                } catch {
                    // Stream closed
                }
            });

            // Subscribe to all topics the user is subscribed to
            const topicUnsubs: (() => void)[] = [];
            const subscribedTopics = getSubscribedTopics(userId);
            subscribedTopics.forEach((topic) => {
                const unsub = pubsub.subscribeToTopic(
                    topic.id as string,
                    (event: PubSubEvent) => {
                        try {
                            controller.enqueue(
                                encoder.encode(`data: ${JSON.stringify(event)}\n\n`)
                            );
                        } catch {
                            // Stream closed
                        }
                    }
                );
                topicUnsubs.push(unsub);
            });

            // Keep-alive every 30 seconds
            const keepAlive = setInterval(() => {
                try {
                    controller.enqueue(encoder.encode(": keepalive\n\n"));
                } catch {
                    clearInterval(keepAlive);
                }
            }, 30000);

            // Cleanup on close
            request.signal.addEventListener("abort", () => {
                unsubUser();
                topicUnsubs.forEach((unsub) => unsub());
                clearInterval(keepAlive);
                try {
                    controller.close();
                } catch {
                    // Already closed
                }
            });
        },
    });

    return new Response(stream, {
        headers: {
            "Content-Type": "text/event-stream",
            "Cache-Control": "no-cache, no-transform",
            Connection: "keep-alive",
        },
    });
}
