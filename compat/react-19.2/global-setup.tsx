import { renderToString } from "react-dom/server";
import type { TestProject } from "vite-plus/test/node";
import "./tests/register";
import { SsrApp } from "./tests/ssr-app";

declare module "vite-plus/test" {
  interface ProvidedContext {
    serverHtml: string;
  }
}

// There is no `document` here, so `<EChart ssr>` renders its SVG placeholder,
// exactly as it does on a server.
export default function setup(project: TestProject): void {
  project.provide("serverHtml", renderToString(<SsrApp svg={null} lazy={null} />));
}
