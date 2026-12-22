// Phones name files "IMG 0912", which tells Google and screen readers nothing.
const FILE_NAME =
  /^(?:img|dsc[nf]?|pxl|vid|mov|image|photo|video|screenshot)?(?:[\d\s_\-.()]|wa(?=\d))+(?:jpe?g|png|heic|webp|mp4|mov)?$/i;

/** Uses the text written in the admin, unless it is empty or just a file name. */
export function galleryAltText(altText: string | null | undefined, mediaType: string): string {
  const text = altText?.trim() ?? "";
  if (text && !FILE_NAME.test(text)) return text;
  return `${mediaType === "video" ? "Video" : "Billede"} fra FRISØR KBH, herrefrisør på Frederiksberg`;
}
