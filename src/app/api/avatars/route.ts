import { db } from "@/db";
import { avatarPresets } from "@/db/schema";
import { ensureSeeded } from "@/lib/seed";
import { getSessionUser, isSameOrigin } from "@/lib/auth";
import { asc, desc, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

function normalizeUsername(value: unknown): string {
  return String(value ?? "").trim().replace(/^@+/, "").toLowerCase();
}

export async function POST(request: Request) {
  const user = await getSessionUser(request);
  if (user?.role !== "admin") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  try {
    await ensureSeeded();
    const body = (await request.json()) as Record<string, unknown>;

    const displayName = String(body.displayName || "").trim().slice(0, 120);
    const rawHandle = String(body.tiktokUsername || "").trim();
    if (!displayName || !rawHandle) return NextResponse.json({ error: "A TikTok username and display name are required" }, { status: 400 });
    const normalizedUsername = normalizeUsername(rawHandle);
    if (!normalizedUsername || normalizedUsername.length > 79) {
      return NextResponse.json({ error: "Valid TikTok username is required" }, { status: 400 });
    }
    const tiktokUsername = `@${rawHandle.replace(/^@+/, "")}`;

    const preset = await db.transaction(async (tx) => {
      // Share the exact lock key/protocol used by the live-event trigger and API.
      await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${normalizedUsername}, 0))`);
      const [existing] = await tx.select({ id: avatarPresets.id })
        .from(avatarPresets)
        .where(sql`lower(regexp_replace(btrim(${avatarPresets.tiktokUsername}), '^@+', '')) = ${normalizedUsername}`)
        .orderBy(desc(avatarPresets.isPinned), asc(avatarPresets.createdAt), asc(avatarPresets.id))
        .for("update")
        .limit(1);

      const visualProfile = {
        displayName,
        tiktokUsername,
        avatarUrl: typeof body.avatarUrl === "string" ? body.avatarUrl.trim().slice(0, 2000) : "",
        frameSlug: String(body.frameSlug || "ember-dragon"),
        nameAnimation: String(body.nameAnimation || "aurora"),
        particleFx: String(body.particleFx || "sparkles"),
        role: String(body.role || "vip"),
        glowColor: String(body.glowColor || "#ff7a18"),
        welcomeMessage: String(body.welcomeMessage || "VIP entered the LIVE!"),
      };

      if (existing) {
        // Re-saving a handle updates its presentation, never resets accumulated counters.
        const [updated] = await tx.update(avatarPresets)
          .set(visualProfile)
          .where(eq(avatarPresets.id, existing.id))
          .returning();
        return { preset: updated, reusedExisting: true };
      }

      const [created] = await tx.insert(avatarPresets)
        .values({
          ...visualProfile,
          isPinned: false,
          coinsTotal: 0,
          likesTotal: 0,
          weeklyCoins: 0,
          allTimeCoins: 0,
          sharesTotal: 0,
        })
        .returning();
      return { preset: created, reusedExisting: false };
    });

    return NextResponse.json(preset);
  } catch (error) {
    console.error("POST /api/avatars failed:", error);
    return NextResponse.json({ error: "Failed to create avatar preset" }, { status: 500 });
  }
}

export async function PATCH(request: Request) {
  const user = await getSessionUser(request);
  if (user?.role !== "admin") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  try {
    await ensureSeeded();
    const body = (await request.json()) as Record<string, unknown>;
    const id = Number(body.id);
    if (!id) {
      return NextResponse.json({ error: "id is required" }, { status: 400 });
    }

    const patch: Partial<typeof avatarPresets.$inferInsert> = {};
    if (typeof body.displayName === "string") patch.displayName = body.displayName;
    if (typeof body.avatarUrl === "string") patch.avatarUrl = body.avatarUrl;
    if (typeof body.frameSlug === "string") patch.frameSlug = body.frameSlug;
    if (typeof body.nameAnimation === "string") patch.nameAnimation = body.nameAnimation;
    if (typeof body.particleFx === "string") patch.particleFx = body.particleFx;
    if (typeof body.role === "string") patch.role = body.role;
    if (typeof body.glowColor === "string") patch.glowColor = body.glowColor;
    if (typeof body.welcomeMessage === "string") patch.welcomeMessage = body.welcomeMessage;
    if (typeof body.isPinned === "boolean") patch.isPinned = body.isPinned;

    const requestedUsername = typeof body.tiktokUsername === "string"
      ? normalizeUsername(body.tiktokUsername)
      : "";
    if (typeof body.tiktokUsername === "string") {
      if (!requestedUsername || requestedUsername.length > 79) {
        return NextResponse.json({ error: "Valid TikTok username is required" }, { status: 400 });
      }
      patch.tiktokUsername = `@${body.tiktokUsername.trim().replace(/^@+/, "")}`;
    }

    const result = await db.transaction(async (tx) => {
      if (requestedUsername) {
        await tx.execute(sql`SELECT pg_advisory_xact_lock(hashtextextended(${requestedUsername}, 0))`);
        const [collision] = await tx.select({ id: avatarPresets.id })
          .from(avatarPresets)
          .where(sql`lower(regexp_replace(btrim(${avatarPresets.tiktokUsername}), '^@+', '')) = ${requestedUsername} AND ${avatarPresets.id} <> ${id}`)
          .limit(1)
          .for("update");
        if (collision) return { conflict: true as const };
      }

      const [updated] = await tx.update(avatarPresets)
        .set(patch)
        .where(eq(avatarPresets.id, id))
        .returning();
      return { conflict: false as const, preset: updated };
    });

    if (result.conflict) {
      return NextResponse.json({ error: "Another avatar preset already uses this TikTok username" }, { status: 409 });
    }
    if (!result.preset) return NextResponse.json({ error: "Avatar preset not found" }, { status: 404 });
    return NextResponse.json({ preset: result.preset });
  } catch (error) {
    console.error("PATCH /api/avatars failed:", error);
    return NextResponse.json({ error: "Failed to update avatar preset" }, { status: 500 });
  }
}

export async function DELETE(request: Request) {
  const user = await getSessionUser(request);
  if (user?.role !== "admin") return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Invalid request origin" }, { status: 403 });
  try {
    await ensureSeeded();
    const { searchParams } = new URL(request.url);
    const id = Number(searchParams.get("id"));
    if (!id) {
      return NextResponse.json({ error: "id is required" }, { status: 400 });
    }
    await db.delete(avatarPresets).where(eq(avatarPresets.id, id));
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/avatars failed:", error);
    return NextResponse.json({ error: "Failed to delete avatar preset" }, { status: 500 });
  }
}
