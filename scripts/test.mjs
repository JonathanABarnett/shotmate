import { readdir } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

// Node 24 strips TypeScript; the loader resolves the app's extensionless imports.
const sourceDir = new URL("./", import.meta.url);
const files = (await readdir(sourceDir))
  .filter((name) => name.endsWith(".test.ts"))
  .map((name) => fileURLToPath(new URL(name, sourceDir)));
if (!files.length) throw new Error("No tests found");
for (const timezone of ["UTC", "America/Chicago"]) {
  console.log(`\nTesting calendar behavior in ${timezone}`);
  const result = spawnSync(process.execPath, ["--import", new URL("test-loader.mjs", sourceDir).href, "--test", ...files], {
    stdio: "inherit", env: { ...process.env, TZ: timezone },
  });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exitCode = result.status ?? 1;
}
