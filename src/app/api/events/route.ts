import { NextRequest } from "next/server";
import { pubsub, PubSubEvent } from "@/lib/pubsub";
import { getSubscribedTopics } from "@/lib/db";

export async function GET(request: NextRequest) {
    const userId = request.nextUrl.searchParams.get("userId");

    if (!userId) {
        return new Response("userId is required", { status: 400 });
    }

    const encoder = new TextEncoder();
    const stream = new ReadableStream({
        start(controller) {
            controller.enqueue(
                encoder.encode(`data: ${JSON.stringify({ type: "connected" })}\n\n`)
            );

            const unsubUser = pubsub.subscribeToUser(userId, (event: PubSubEvent) => {
                try {
                    controller.enqueue(
                        encoder.encode(`data: ${JSON.stringify(event)}\n\n`)
                    );
                } catch {
                }
            });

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
                        }
                    }
                );
                topicUnsubs.push(unsub);
            });

            const keepAlive = setInterval(() => {
                try {
                    controller.enqueue(encoder.encode(": keepalive\n\n"));
                } catch {
                    clearInterval(keepAlive);
                }
            }, 30000);

            request.signal.addEventListener("abort", () => {
                unsubUser();
                topicUnsubs.forEach((unsub) => unsub());
                clearInterval(keepAlive);
                try {
                    controller.close();
                } catch {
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
