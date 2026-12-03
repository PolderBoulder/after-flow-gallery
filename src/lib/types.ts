// DTOs shared by server and client components.
export type PhotoDTO = {
  id: string;
  eventId: string;
  width: number;
  height: number;
  blur: string;
  color: string;
  title: string;
  caption: string;
  alt: string;
  takenAt: string | null;
  exif: Record<string, string | number>;
  photographer: string | null;
  thumb: string;
  src: string;
  full: string;
  srcSet: string;
  avifSrcSet: string;
};

export type EventCard = {
  id: string;
  slug: string;
  title: string;
  date: string | null;
  endDate: string | null;
  location: string;
  photoCount: number;
  isFeatured: boolean;
  isPasswordProtected: boolean;
  categories: { name: string; slug: string }[];
  cover: PhotoDTO | null;
};

export type DownloadPolicy = {
  allowDownloads: boolean;
  allowWeb: boolean;
  allowOriginal: boolean;
  allowAlbumZip: boolean;
  allowEventZip: boolean;
};

export type GalleryLayout = "justified" | "masonry" | "grid" | "editorial" | "slideshow";
