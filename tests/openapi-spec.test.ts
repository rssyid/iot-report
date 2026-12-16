import { describe, it, expect } from "vitest";
import fs from "node:fs";
import path from "node:path";
import { openApiSpec, type HttpMethod } from "../src/app/api-docs/openapi";

function collectRouteFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectRouteFiles(full));
    } else if (entry.name === "route.ts") {
      results.push(full);
    }
  }
  return results;
}

describe("openApiSpec consistency", () => {
  it("documents every API route and exported HTTP method accurately", () => {
    const apiRoot = path.resolve(__dirname, "../src/app/api");
    const routeFiles = collectRouteFiles(apiRoot);
    const actualRoutes = new Map<string, Set<HttpMethod>>();

    for (const file of routeFiles) {
      const rel = path.relative(apiRoot, path.dirname(file)).replace(/\\/g, "/");
      const openApiPath =
        "/api/" + rel.replace(/\[([^\]]+)\]/g, "{$1}");
      const source = fs.readFileSync(file, "utf8");
      const matches = Array.from(
        source.matchAll(/export\s+async\s+function\s+(GET|POST|PUT|PATCH|DELETE)\b/g)
      );
      const methods = new Set<HttpMethod>(
        matches.map((m) => m[1].toLowerCase() as HttpMethod)
      );
      actualRoutes.set(openApiPath, methods);
    }

    expect(Object.keys(openApiSpec.paths).sort()).toEqual(
      Array.from(actualRoutes.keys()).sort()
    );

    for (const [routePath, expectedMethods] of actualRoutes.entries()) {
      const specMethods = new Set(
        Object.keys(openApiSpec.paths[routePath] ?? {}) as HttpMethod[]
      );
      expect(specMethods).toEqual(expectedMethods);
    }
  });

  it("contains no em dashes in OpenAPI spec or ApiDocsViewer", () => {
    const viewerPath = path.resolve(
      __dirname,
      "../src/app/api-docs/ApiDocsViewer.tsx"
    );
    const viewerSource = fs.readFileSync(viewerPath, "utf8");
    expect(JSON.stringify(openApiSpec)).not.toContain("\u2014");
    expect(viewerSource).not.toContain("\u2014");
  });
});
