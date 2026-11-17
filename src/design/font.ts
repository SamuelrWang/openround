import { Figtree } from "next/font/google";

/**
 * The reference is set in a Google-Sans-like geometric grotesk: double-storey a, single-storey g,
 * round o, slanted t terminal, straight-tailed y, open 3. Figtree is the closest free match.
 */
export const designFont = Figtree({ subsets: ["latin"], weight: ["300", "400", "500", "600"], display: "swap" });
