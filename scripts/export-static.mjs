// Builds the static `out/` bundle used by the Android (Capacitor) wrapper.
// The server-only API routes (PostgreSQL demo storage) live in src/app/api and
// are not supported by `output: "export"`, so they are moved aside for the
// duration of the static build and restored afterwards. The app then stores
// changes on the device with localStorage.
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { rename, rm } from "node:fs/promises";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const api = path.join(root, "src/app/api");
const backup = path.join(root, ".api-export-backup");

process.chdir(root);

// Start from a clean Next.js cache so stale generated route types from
// `next dev` (which still point at the API routes removed for this build)
// do not break the type check. The export lands in `out/`.
await rm(path.join(root, ".next"), { recursive: true, force: true });

if (!existsSync(api) && existsSync(backup)) {
  // Recover from an interrupted earlier run.
  await rename(backup, api);
}

const hasApi = existsSync(api);
if (hasApi) await rename(api, backup);
try {
  const r = spawnSync(
    process.platform === "win32" ? "npx.cmd" : "npx",
    ["next", "build"],
    {
      stdio: "inherit",
      shell: process.platform === "win32",
      env: { ...process.env, NEXT_STATIC_EXPORT: "1" },
    },
  );
  if (r.status !== 0) process.exitCode = r.status ?? 1;
} finally {
  if (hasApi && existsSync(backup)) await rename(backup, api);
}
