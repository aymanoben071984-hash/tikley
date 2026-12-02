import { NextRequest } from "next/server";

export const runtime = "nodejs";

const IMAGE_IDS: Record<string, string> = {
  "country-egypt": "photo-1539650116574-75c0c6d73f6e",
  "country-france": "photo-1502602898657-3e91760cbb34",
  "country-japan": "photo-1493976001445-7d7a764b8f4b",
  "food-couscous": "photo-1512621776951-a57141f2eefd",
  "food-pizza": "photo-1579751626657-72bc17010498",
  "food-sushi": "photo-1579871494447-9811cf80d66c",
  "religion-quran": "photo-1609599006353-e629aaabfeae",
  "religion-kaaba": "photo-1564769625905-50e93615e769",
  "religion-month": "photo-1519817650390-64a93db51149",
  "culture-space": "photo-1614728263952-84ea256f9679",
  "culture-books": "photo-1507842217343-583bb7270b66",
  "culture-music": "photo-1520523839897-bd0b52f945a0",
};

export async function GET(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id") || "";
  const photoId = IMAGE_IDS[id];
  if (!photoId) {
    return Response.json({ error: "Unknown picture quiz image" }, { status: 404 });
  }

  const source = new URL(`https://images.unsplash.com/${photoId}`);
  source.searchParams.set("auto", "format");
  source.searchParams.set("fit", "crop");
  source.searchParams.set("q", "85");
  source.searchParams.set("w", "1200");

  try {
    const upstream = await fetch(source, {
      headers: { "User-Agent": "Tikley-PictureQuiz/1.0", Accept: "image/avif,image/webp,image/*,*/*;q=0.8" },
      signal: AbortSignal.timeout(12000),
      cache: "force-cache",
      next: { revalidate: 86400 },
    });
    if (!upstream.ok) {
      return Response.json({ error: "Picture source unavailable", upstreamStatus: upstream.status }, { status: 502 });
    }

    const contentType = upstream.headers.get("content-type") || "image/jpeg";
    if (!contentType.startsWith("image/")) {
      return Response.json({ error: "Picture source returned a non-image response" }, { status: 502 });
    }

    return new Response(upstream.body, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return Response.json({ error: "Unable to load picture from image provider" }, { status: 502 });
  }
}
