import { NextRequest, NextResponse } from "next/server";
import { createUser, getUserByUsername } from "@/lib/db";
import { v4 as uuidv4 } from "uuid";

// POST /api/users – Register / login a user
export async function POST(request: NextRequest) {
    try {
        const { username } = await request.json();

        if (!username || typeof username !== "string" || username.trim().length === 0) {
            return NextResponse.json(
                { error: "Username is required" },
                { status: 400 }
            );
        }

        const trimmed = username.trim();

        // Check if user already exists
        const existing = getUserByUsername(trimmed);
        if (existing) {
            return NextResponse.json({ user: existing });
        }

        // Generate a random avatar color
        const colors = [
            "#6366f1", "#8b5cf6", "#a855f7", "#d946ef", "#ec4899",
            "#f43f5e", "#ef4444", "#f97316", "#f59e0b", "#eab308",
            "#84cc16", "#22c55e", "#10b981", "#14b8a6", "#06b6d4",
            "#0ea5e9", "#3b82f6", "#6366f1",
        ];
        const avatarColor = colors[Math.floor(Math.random() * colors.length)];

        const user = createUser(uuidv4(), trimmed, avatarColor);
        return NextResponse.json({ user }, { status: 201 });
    } catch (error) {
        console.error("Error creating user:", error);
        return NextResponse.json(
            { error: "Failed to create user" },
            { status: 500 }
        );
    }
}
