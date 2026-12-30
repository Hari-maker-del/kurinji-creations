import localFont from "next/font/local";

/*
 * Both are under the SIL Open Font License. Marcellus is the file as published. Anek Tamil is cut down for phones:
 * weights 400 to 700 and widths 86% to 98%, which is all the site uses. Made with fonttools
 * (varLib.instancer, then pyftsubset) from @fontsource-variable/anek-tamil 6.0.0.
 * The rupee sign has a file of its own. It used to pull in the whole Tamil set, 193 KB, on every page.
 */
const text = localFont({ src: "./anek-text.woff2", weight: "400 700", style: "normal", display: "swap", variable: "--anek", declarations: [{ prop: "font-stretch", value: "86% 98%" }] });
const rupee = localFont({ src: "./anek-rupee.woff2", weight: "400 700", style: "normal", display: "swap", variable: "--anek-rupee", adjustFontFallback: false, declarations: [{ prop: "font-stretch", value: "86% 98%" }, { prop: "unicode-range", value: "U+20B9" }] });
/** Fetched only when a page has Tamil letters on it. */
const tamil = localFont({ src: "./anek-tamil.woff2", weight: "400 700", style: "normal", display: "swap", variable: "--anek-tamil", preload: false, adjustFontFallback: false, declarations: [{ prop: "font-stretch", value: "86% 98%" }, { prop: "unicode-range", value: "U+0B80-0BFF, U+200B-200D, U+25CC" }] });
const mark = localFont({ src: "./marcellus.woff2", weight: "400", display: "swap", variable: "--marcellus", preload: false, adjustFontFallback: "Times New Roman" });

export const fonts = [text, rupee, tamil, mark].map(f => f.variable).join(" ");
