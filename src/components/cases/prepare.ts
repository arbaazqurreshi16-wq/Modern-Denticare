import { maxPhotoBytes, photoFileError, sniffPhotoType, type PhotoType } from "@/lib/portal/cases";

const toBlob = (canvas: HTMLCanvasElement, type: PhotoType) => new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, 0.9));

/**
 * Checks a chosen photo, then redraws it. The new copy carries none of the original's hidden details
 * (such as GPS location, time or camera). Throws an Error with a message that can be shown.
 */
export async function preparePhoto(file: File, { longestSide = 2400, maxBytes = maxPhotoBytes, fileError = photoFileError } = {}): Promise<{ blob: Blob; type: PhotoType }> {
  const problem = fileError(file);
  if (problem) throw new Error(problem);
  const real = sniffPhotoType(new Uint8Array(await file.slice(0, 12).arrayBuffer()));
  if (!real) throw new Error("That file is not a JPEG, PNG or WebP photo.");
  const unreadable = new Error("That photo could not be read. Try another one.");
  const image = await createImageBitmap(file).catch(() => { throw unreadable; });
  const scale = Math.min(1, longestSide / Math.max(image.width, image.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(image.width * scale));
  canvas.height = Math.max(1, Math.round(image.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw unreadable;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  image.close();
  let blob = await toBlob(canvas, real);
  if (!blob || blob.size > maxBytes) {
    // JPEG has no transparency, so put white behind the picture first.
    context.globalCompositeOperation = "destination-over";
    context.fillStyle = "#ffffff";
    context.fillRect(0, 0, canvas.width, canvas.height);
    blob = await toBlob(canvas, "image/jpeg");
  }
  if (!blob || blob.size > maxBytes) throw new Error("The photo is too large. Try a smaller one.");
  // A browser that cannot write the requested format hands back PNG.
  return { blob, type: blob.type as PhotoType };
}
