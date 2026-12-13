/* eslint-disable @next/next/no-img-element -- fixed, local SVG illustrations: nothing to optimize */
import type { ImageResource } from "@/lib/live/present/resources";

export function ImageCard({ image }: { image: ImageResource }) {
  return (
    <figure className="flex flex-col gap-2">
      <img src={image.src} alt={image.alt} className="block h-auto w-full border-[3px] border-line bg-ink" />
      <figcaption className="text-sm text-mute">
        {image.description} <span className="opacity-80">· {image.attribution.source}.</span>
      </figcaption>
    </figure>
  );
}
