import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test } from "node:test";
import sitemap from "../src/app/sitemap";
import { siteConfig } from "../src/data/site";
import { galleryAltText } from "../src/lib/seo/gallery-alt";
import { buildBusinessJsonLd, serializeJsonLd } from "../src/lib/seo/json-ld";
import { pageMetadata } from "../src/lib/seo/metadata";

const services = [
  { id: "a", name: "Herreklip", price: 200, description: "Med saks" },
  { id: "b", name: "Voks", price: 50 },
  { id: "c", name: "Spørg os", price: 0 },
];

test("each page points to itself, not to the front page", () => {
  const booking = pageMetadata({ title: "Book", description: "Tid", path: "/booking" });
  assert.equal(booking.alternates?.canonical, "/booking");
  assert.equal(booking.openGraph?.url, "/booking");
  assert.equal(booking.openGraph?.title, "Book");
});

test("titles and descriptions fit in Google's results", () => {
  assert.ok(siteConfig.seo.defaultTitle.length <= 60, String(siteConfig.seo.defaultTitle.length));
  assert.ok(siteConfig.seo.defaultDescription.length <= 160, String(siteConfig.seo.defaultDescription.length));
});

test("business details use a real type and the prices from the price list", () => {
  const data = buildBusinessJsonLd(services);
  assert.equal(data["@type"], "HairSalon");
  assert.equal(data.priceRange, "50–200 kr.");
  assert.equal(data.hasOfferCatalog?.itemListElement.length, 2);
  assert.equal(data.openingHoursSpecification.length, 6);
  for (const image of data.image) assert.ok(existsSync(`public${new URL(image).pathname}`), image);
});

test("business details still work when the price list cannot be loaded", () => {
  const data = buildBusinessJsonLd([]);
  assert.equal("priceRange" in data, false);
  assert.equal(data.address.postalCode, "1800");
});

test("text from the admin cannot close the script tag", () => {
  const html = serializeJsonLd({ name: "</script><script>alert(1)" });
  assert.equal(html.includes("<"), false);
  assert.equal(JSON.parse(html).name, "</script><script>alert(1)");
});

test("file names are replaced, real descriptions are kept", () => {
  for (const name of ["", null, "IMG 0912", "IMG_6432.HEIC", "img-1", "20260812 1203", "DSC01234", "IMG-20260812-WA0001.jpg"])
    assert.match(galleryAltText(name, "image"), /^Billede fra FRISØR KBH/, String(name));
  assert.match(galleryAltText("IMG 0912", "video"), /^Video fra/);
  for (const name of ["Skin fade", "Herreklip 2026", "Imgeneret klip", "Videoklip af skægtrimning", "Video 2 af skægtrimning"])
    assert.equal(galleryAltText(name, "image"), name);
});

test("the sitemap lists only public pages", () => {
  assert.deepEqual(sitemap().map((page) => page.url.replace(siteConfig.url, "") || "/"), ["/", "/booking", "/privatlivspolitik"]);
});
