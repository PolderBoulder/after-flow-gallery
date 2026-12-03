import type { Metadata } from "next";
import { EventView } from "@/components/public/event-view";
import { eventMetadata } from "@/lib/data/event-metadata";

type P = { params: Promise<{ slug: string; album: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { slug, album } = await params;
  return eventMetadata(slug, { albumSlug: album });
}
export default async function AlbumPage({ params }: P) {
  const { slug, album } = await params;
  return <EventView slug={slug} albumSlug={album} />;
}
