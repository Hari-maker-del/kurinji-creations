import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RichText } from "@/components/content/RichText";

const html = (text: string) => renderToStaticMarkup(<RichText text={text} />);

describe("RichText", () => {
  it("renders the supported markdown subset", () => {
    const out = html("## Care\n\n- Keep **dry**\n- Store flat\n\nSee [FAQ](/faq) or [mail](mailto:hi@example.com).");
    expect(out).toContain("<h2>Care</h2>");
    expect(out).toContain("<li>Keep <strong>dry</strong></li>");
    expect(out).toContain('<a href="/faq">FAQ</a>');
  });
  it("escapes HTML and refuses dangerous links", () => {
    const out = html('<script>alert(1)</script> [x](javascript:alert(1)) [y](//evil.example/path)');
    expect(out).not.toContain("<script>");
    expect(out).not.toContain('href="javascript');
    expect(out).not.toContain('href="//evil');
  });
  it("opens external links safely", () => {
    expect(html("[Insta](https://instagram.com/x)")).toContain('rel="noopener noreferrer"');
  });
});
