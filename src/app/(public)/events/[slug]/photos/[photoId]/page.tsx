import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EventView } from "@/components/public/event-view";
import { eventMetadata } from "@/lib/data/event-metadata";
import { isUuid } from "@/lib/utils";

type P = { params: Promise<{ slug: string; photoId: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  const { slug, photoId } = await params;
  return eventMetadata(slug, isUuid(photoId) ? { photoId } : {});
}
/** Shareable per-photo URL: renders the event gallery with the viewer opened on this photo. */
export default async function PhotoPage({ params }: P) {
  const { slug, photoId } = await params;
  if (!isUuid(photoId)) notFound();
  return <EventView slug={slug} openPhotoId={photoId} />;
}
