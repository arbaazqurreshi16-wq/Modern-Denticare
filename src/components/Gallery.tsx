import { PhotoFrame, Section } from "./ui";
import { gallery } from "@/data/clinic";

export function Gallery() {
  return (
    <Section tinted title="Inside the clinic" intro="A look at where you will be seen.">
      <ul className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {gallery.map((photo, i) => (
          <li key={photo.src + i}>
            <PhotoFrame photo={photo} sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" />
            <p className="mt-2 text-sm text-slate-body">{photo.alt}</p>
          </li>
        ))}
      </ul>
    </Section>
  );
}
