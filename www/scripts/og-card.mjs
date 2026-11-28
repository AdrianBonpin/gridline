/**
 * The social preview card, as a satori element tree.
 *
 * It lives apart from `generate-og.mjs` so the tagline it renders can be
 * asserted: the script writes a PNG, and a PNG cannot be read back in a test.
 * The card takes the product claim from `src/data/product.json` — the same
 * source the layout's default description and the structured data read — so the
 * image, the served metadata and the page cannot describe different products.
 *
 * The values here are the image's own: a 1200×630 canvas at a scale no page
 * uses. They are not site design, so `www/DESIGN.md`'s Declared Scale (which
 * governs `www/src` and the first-party script) does not reach them.
 */

/**
 * @param {{ name: string, description: string }} product
 * @param {{ width?: number, height?: number, site?: string, iconDataUri?: string }} [options]
 */
export function buildOgCard(product, options = {}) {
  const { width = 1200, height = 630, site = "getgridline.app", iconDataUri } = options;

  return {
    type: "div",
    props: {
      style: {
        width,
        height,
        background: "#0a0a0a",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        padding: 80,
        fontFamily: "Outfit",
        color: "#fafafa",
        position: "relative",
      },
      children: [
        {
          type: "div",
          props: {
            style: {
              position: "absolute",
              inset: 0,
              background: "radial-gradient(circle at 50% 0%, rgba(59,130,246,0.15), transparent 60%)",
            },
          },
        },
        iconDataUri
          ? {
              type: "img",
              props: {
                src: iconDataUri,
                width: 140,
                height: 140,
                style: { marginBottom: 40 },
              },
            }
          : null,
        {
          type: "h1",
          props: {
            style: {
              fontFamily: "Literata",
              fontSize: 84,
              fontWeight: 400,
              lineHeight: 1.05,
              textAlign: "center",
              margin: 0,
              letterSpacing: "-0.02em",
            },
            children: product.name,
          },
        },
        {
          type: "p",
          props: {
            style: {
              fontSize: 32,
              color: "rgba(255,255,255,0.55)",
              marginTop: 24,
              textAlign: "center",
              maxWidth: 800,
            },
            children: product.description,
          },
        },
        {
          type: "div",
          props: {
            style: {
              position: "absolute",
              bottom: 48,
              fontSize: 22,
              color: "rgba(255,255,255,0.35)",
              fontFamily: "Outfit",
            },
            children: site,
          },
        },
      ].filter(Boolean),
    },
  };
}
