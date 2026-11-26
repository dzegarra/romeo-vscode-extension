import { describe, expect, it } from "vitest";
import { isEmptyRichText, richTextHtml, sanitizeRichText as s } from "./richText";

describe("allow-list", () => {
  it("keeps every allowed element", () => {
    const html =
      "<div><p>a<br>b</p><b>b</b><strong>s</strong><i>i</i><em>e</em><u>u</u><s>x</s><code>c</code><pre>p</pre>" +
      "<h1>1</h1><h2>2</h2><h3>3</h3><h4>4</h4><h5>5</h5><h6>6</h6><blockquote>q</blockquote></div>";
    expect(s(html)).toBe(html);
  });
  it("keeps tables and lists", () => {
    const html =
      "<table><thead><tr><th>h</th></tr></thead><tbody><tr><td>c</td></tr></tbody></table><ul><li>a</li></ul><ol><li>b</li></ol>";
    expect(s(html)).toBe(html);
  });
  it("lower-cases tag names and drops other elements, keeping their text", () => {
    expect(s("<SPAN>a</SPAN><font color=red>b</font><B>c</B>")).toBe("ab<b>c</b>");
  });
  it("removes script, style, iframe and object with their content", () => {
    expect(s("a<script>alert(1)</script>b")).toBe("ab");
    expect(s("a<STYLE>p{}</STYLE>b")).toBe("ab");
    expect(s("a<iframe src=x>inner</iframe>b")).toBe("ab");
    expect(s("a<object><object>x</object>y</object>b")).toBe("ab");
    expect(s("a<script>if (a<b) x</script >b")).toBe("ab");
    expect(s("a<script>never closed")).toBe("a");
  });
  it("removes every attribute but a href and img src", () => {
    expect(s('<p style="x" class="y" id="z" onclick="evil()">t</p>')).toBe("<p>t</p>");
    expect(s('<a href="https://x.com/" onclick="e()" class="c">l</a>')).toBe(
      '<a href="https://x.com/">l</a>',
    );
    expect(s('<img src="https://x.com/i.png" onerror="e()" alt="a">')).toBe(
      '<img src="https://x.com/i.png">',
    );
  });
  it("drops comments and doctype", () => {
    expect(s("<!DOCTYPE html>a<!-- <b>x</b> -->b")).toBe("ab");
  });
});

describe("links", () => {
  it("keeps http, https and mailto", () => {
    expect(s('<a href="http://a.b/">x</a>')).toBe('<a href="http://a.b/">x</a>');
    expect(s("<a href='mailto:a@b.c'>x</a>")).toBe('<a href="mailto:a@b.c">x</a>');
    expect(s("<a href=https://a.b/?q=1&amp;r=2>x</a>")).toBe(
      '<a href="https://a.b/?q=1&amp;r=2">x</a>',
    );
  });
  it("drops javascript: and other schemes but keeps the text", () => {
    expect(s('<a href="javascript:alert(1)">click</a>')).toBe("click");
    expect(s('<a href="data:text/html,x">click</a>')).toBe("click");
    expect(s('<a href="/relative">click</a>')).toBe("click");
    expect(s("<a>no href</a>")).toBe("no href");
  });
  it("sees through case, whitespace and entity tricks", () => {
    expect(s('<a href="JaVaScRiPt:alert(1)">x</a>')).toBe("x");
    expect(s('<a href=" \tjava\nscript:alert(1)">x</a>')).toBe("x");
    expect(s('<a href="jav&#x61;script:alert(1)">x</a>')).toBe("x");
    expect(s('<a href="jav&#97;script&colon;alert(1)">x</a>')).toBe("x");
    expect(s('<a href="&#106;avascript:alert(1)">x</a>')).toBe("x");
  });
  it("keeps only http(s) images", () => {
    expect(s('<img src="javascript:x">')).toBe("");
    expect(s('<img src="data:image/png;base64,AA==">')).toBe("");
    expect(s("<img>")).toBe("");
  });
  it("escapes a quote inside an href", () => {
    expect(s("<a href='https://a.b/\"x'>t</a>")).toBe('<a href="https://a.b/&quot;x">t</a>');
  });
});

describe("structure and text", () => {
  it("handles nested lists", () => {
    const html = "<ul><li>a<ul><li>b</li></ul></li><li>c</li></ul>";
    expect(s(html)).toBe(html);
  });
  it("closes unclosed tags", () => {
    expect(s("<p><b>bold <i>both")).toBe("<p><b>bold <i>both</i></b></p>");
    expect(s("<ul><li>a<li>b</ul>")).toBe("<ul><li>a</li><li>b</li></ul>");
    expect(s("<p>a<p>b")).toBe("<p>a</p><p>b</p>");
    expect(s("<table><tr><td>a<td>b<tr><td>c</table>")).toBe(
      "<table><tr><td>a</td><td>b</td></tr><tr><td>c</td></tr></table>",
    );
  });
  it("ignores stray closing tags", () => {
    expect(s("a</b>b</div></p>c")).toBe("abc");
    expect(s("<b>a</i>b</b>")).toBe("<b>ab</b>");
  });
  it("keeps valid entities escaped and decodes the rest", () => {
    expect(s("a &amp; b &lt;script&gt; &#60;b&#62; &copy; &nbsp;")).toBe(
      "a &amp; b &lt;script&gt; &lt;b&gt; &amp;copy;  ",
    );
  });
  it("never lets text become markup", () => {
    expect(s("&lt;script&gt;alert(1)&lt;/script&gt;")).toBe(
      "&lt;script&gt;alert(1)&lt;/script&gt;",
    );
    expect(s("1 < 2 and 3 > 2")).toBe("1 &lt; 2 and 3 &gt; 2");
    expect(s("a <b")).toBe("a &lt;b");
  });
  it("copes with attribute oddities", () => {
    expect(s('<p title="a>b" onclick=x>t</p>')).toBe("<p>t</p>");
    expect(s("<p/>t")).toBe("<p>t</p>");
    expect(s('<p "x>t</p>')).toBe("<p>t</p>");
  });
  it("is stable on its own output", () => {
    const html =
      '<p>a &amp; b<a href="https://x.com/?a=1&amp;b=2">l</a><img src="https://x.com/i.png"></p>';
    expect(s(s(html))).toBe(s(html));
  });
});

describe("empty fields", () => {
  it("treats nothing visible as empty", () => {
    expect(isEmptyRichText(s(""))).toBe(true);
    expect(isEmptyRichText(s("   \n "))).toBe(true);
    expect(isEmptyRichText(s("<div><br></div>"))).toBe(true);
    expect(isEmptyRichText(s("<p>&nbsp;</p>"))).toBe(true);
    expect(isEmptyRichText(s("<script>x</script>"))).toBe(true);
    expect(isEmptyRichText(s("<p>x</p>"))).toBe(false);
    expect(isEmptyRichText(s('<img src="https://x.com/i.png">'))).toBe(false);
  });
  it("richTextHtml is undefined for an empty or missing field", () => {
    expect(richTextHtml(undefined)).toBeUndefined();
    expect(richTextHtml(null)).toBeUndefined();
    expect(richTextHtml("<div> </div>")).toBeUndefined();
    expect(richTextHtml("<div>a</div>")).toBe("<div>a</div>");
  });
});
