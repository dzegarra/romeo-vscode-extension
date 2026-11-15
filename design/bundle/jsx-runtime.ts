// The canvas and the design system load React 18 as the global `React` (a UMD build), which has no
// `react/jsx-runtime` module. The design bundle maps that module here.
import React from "react";

type Props = Record<string, unknown> & { children?: unknown };
export const Fragment = React.Fragment;
export function jsx(type: React.ElementType, props: Props, key?: React.Key): React.ReactElement {
  return React.createElement(type, key === undefined ? props : { ...props, key });
}
export const jsxs = jsx;
