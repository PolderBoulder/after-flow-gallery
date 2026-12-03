import type { Metadata } from "next";
import { EventView } from "@/components/public/event-view";
import { eventMetadata } from "@/lib/data/event-metadata";

type P = { params: Promise<{ slug: string }> };
export async function generateMetadata({ params }: P): Promise<Metadata> {
  return eventMetadata((await params).slug);
}
export default async function EventPage({ params }: P) {
  return <EventView slug={(await params).slug} />;
}
