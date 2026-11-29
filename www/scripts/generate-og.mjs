import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import satori from "satori";
import sharp from "sharp";
import { buildOgCard } from "./og-card.mjs";

/**
 * Draws the social preview image from the card in `og-card.mjs`.
 *
 * The tagline is not written here: it is the product claim in
 * `src/data/product.json`, the same source the layout's default description and
 * the structured data read. This runs from `prebuild`, so `bun run build:www`
 * (and the CI job that builds the site before the tests) regenerates the image
 * from that one claim — a preview showing a retired tagline is a stale
 * committed artifact, not a code path that can drift.
 */
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

const product = JSON.parse(fs.readFileSync(path.resolve(root, "src/data/product.json"), "utf8"));

const literataPath = path.resolve(__dirname, "fonts/or3PQ6P12-iJxAIgLa78DkrbXsDgk0oVDaDPYLanFLHpPf2TbBG_F_Y.ttf");
const outfitPath = path.resolve(__dirname, "fonts/QGYyz_MVcBeNP4NjuGObqx1XmO1I4TC1C4E.ttf");
const iconPath = path.resolve(root, "public/gridline-icon.svg");

const fonts = [
  { name: "Literata", data: fs.readFileSync(literataPath), weight: 400, style: "normal" },
  { name: "Outfit", data: fs.readFileSync(outfitPath), weight: 400, style: "normal" },
];

const iconSvg = fs.readFileSync(iconPath, "utf-8");
const iconDataUri = `data:image/svg+xml;base64,${Buffer.from(iconSvg).toString("base64")}`;

const element = buildOgCard(product, { iconDataUri });

const svg = await satori(element, { width: 1200, height: 630, fonts });
const png = await sharp(Buffer.from(svg)).png().toBuffer();
const outPath = path.resolve(root, "public/og.png");
fs.writeFileSync(outPath, png);
console.log(`OG image written to ${outPath}`);
