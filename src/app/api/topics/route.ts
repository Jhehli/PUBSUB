import { NextRequest, NextResponse } from "next/server";
import {
    createTopic,
    getAllTopics,
    isSubscribed,
} from "@/lib/db";
import { v4 as uuidv4 } from "uuid";

// GET /api/topics – Get all topics
export async function GET(request: NextRequest) {
    try {
        const userId = request.headers.get("x-user-id");
        const topics = getAllTopics();

        // Augment each topic with subscription status for the current user
        const augmented = topics.map((topic) => ({
            ...topic,
            is_subscribed: userId ? isSubscribed(userId, topic.id as string) : false,
        }));

        return NextResponse.json({ topics: augmented });
    } catch (error) {
        console.error("Error fetching topics:", error);
        return NextResponse.json(
            { error: "Failed to fetch topics" },
            { status: 500 }
        );
    }
}

// POST /api/topics – Create a new topic
export async function POST(request: NextRequest) {
    try {
        const userId = request.headers.get("x-user-id");
        if (!userId) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const { title, description } = await request.json();

        if (!title || typeof title !== "string" || title.trim().length === 0) {
            return NextResponse.json(
                { error: "Title is required" },
                { status: 400 }
            );
        }

        const topic = createTopic(
            uuidv4(),
            title.trim(),
            description?.trim() || "",
            userId
        );

        return NextResponse.json({ topic }, { status: 201 });
    } catch (error) {
        console.error("Error creating topic:", error);
        return NextResponse.json(
            { error: "Failed to create topic" },
            { status: 500 }
        );
    }
}
