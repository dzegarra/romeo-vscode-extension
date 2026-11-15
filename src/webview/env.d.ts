declare module "*.module.css" {
  const classes: Readonly<Record<string, string>>;
  export default classes;
}

declare module "*.css";

/** A file's text (Vite `?raw`): the stories show each component's README on its docs page. */
declare module "*.md?raw" {
  const text: string;
  export default text;
}
