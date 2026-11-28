// The HTML shell of the sidebar webview (pure, so the CSP test can read it): the strict policy of
// docs/architecture.md (Webviews), one stylesheet and one script from the extension, nothing inline.

/**
 * `cspSource` is the webview's; `src` turns a file of dist/webview into its webview URI; `page` is
 * the bundle's name (`myWork` for the sidebar, `details` for the details panel).
 */
export function shellHtml(
  cspSource: string,
  src: (file: string) => string,
  page = "myWork",
  rootData: Record<string, string> = {},
): string {
  const csp = [
    "default-src 'none'",
    `script-src ${cspSource}`,
    `style-src ${cspSource}`,
    `font-src ${cspSource}`,
    `img-src ${cspSource} data:`,
  ].join("; ");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${csp}">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="${src(`${page}.css`)}">
</head>
<body>
<div id="root"${Object.entries(rootData)
    .map(([k, v]) => ` data-${k}="${v.replace(/[^\w.-]/g, "")}"`)
    .join("")}></div>
<script src="${src(`${page}.js`)}"></script>
</body>
</html>`;
}
