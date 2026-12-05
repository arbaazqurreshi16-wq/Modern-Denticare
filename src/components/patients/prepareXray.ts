import { sniffPhotoType, type PhotoType } from "@/lib/portal/cases";
import { keepsOriginal, maxXrayBytes, xrayFileError, type Modality } from "@/lib/portal/patients";
import { preparePhoto } from "../cases/prepare";

/** Checks a chosen image by its contents. Throws an Error with a message that can be shown. */
export async function prepareXray(file: File, modality: Modality): Promise<{ blob: Blob; type: PhotoType }> {
  const problem = xrayFileError(file);
  if (problem) throw new Error(problem);
  const type = sniffPhotoType(new Uint8Array(await file.slice(0, 12).arrayBuffer()));
  if (!type) throw new Error("That file is not a JPEG, PNG or WebP image.");
  if (keepsOriginal(modality)) return { blob: file.slice(0, file.size, type), type };
  return preparePhoto(file, { longestSide: 8000, maxBytes: maxXrayBytes, fileError: xrayFileError });
}
