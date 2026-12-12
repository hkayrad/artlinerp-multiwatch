#!/usr/bin/env node
import { execFileSync, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const PRESERVED_TOP_ENTRIES = new Set([
  "cgi-bin",
  ".cpanel",
  "error_log",
  "uploads",
  "fanart-data",
  // Metadata-only JSON stores beside fanart-data (#33, #36): losing these
  // on deploy would wipe the approved screenshots + video galleries.
  "screenshots-data",
  "ai-data",
  "videos-data",
  "clips-data",
  "cards-data",
  "streamers.json",
]);
const PRESERVED_WELL_KNOWN = new Set(["acme-challenge", "pki-validation"]);
const PRESERVED_API_FILES = new Set(["config.php", "error_log"]);
const EXCLUDED_DIST_FILES = new Set(["./api/config.php", "./streamers.json"]);

function loadDotEnv() {
  for (const filename of [".env.local", ".env"]) {
    const envPath = path.resolve(process.cwd(), filename);
    if (!fs.existsSync(envPath)) continue;
    const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith("#")) continue;
      const eqIdx = line.indexOf("=");
      if (eqIdx === -1) continue;
      const key = line.slice(0, eqIdx).trim();
      let value = line.slice(eqIdx + 1).trim();
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (!(key in process.env)) {
        process.env[key] = value;
      }
    }
  }
}

function listLocalFiles(dir, prefix = ".") {
  const files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = `${prefix}/${entry.name}`;
    if (EXCLUDED_DIST_FILES.has(rel)) continue;
    if (entry.isDirectory()) {
      files.push(...listLocalFiles(full, rel));
    } else {
      files.push(rel);
    }
  }
  return files.sort();
}

function createCpanelClient({ baseUrl, user, token }) {
  const authHeader = `cpanel ${user}:${token}`;
  let useApi2Unlink = false;

  async function requestJson(urlPath, init = {}) {
    const response = await fetch(`${baseUrl}${urlPath}`, {
      ...init,
      headers: {
        Authorization: authHeader,
        ...(init.headers ?? {}),
      },
      signal: AbortSignal.timeout(120_000),
    });

    const text = await response.text();
    let payload;
    try {
      payload = JSON.parse(text);
    } catch {
      throw new Error(
        `Unexpected non-JSON response (${response.status}) from ${urlPath}: ${text.slice(0, 300)}`,
      );
    }

    if (!response.ok) {
      throw new Error(
        `cPanel HTTP ${response.status} on ${urlPath}: ${JSON.stringify(payload)}`,
      );
    }
    return payload;
  }

  async function uapi(moduleName, funcName, params = {}, init = {}) {
    const query = new URLSearchParams(params).toString();
    const urlPath = `/execute/${moduleName}/${funcName}${query ? `?${query}` : ""}`;
    const payload = await requestJson(urlPath, init);
    if (payload?.status !== 1) {
      const errs = Array.isArray(payload?.errors)
        ? payload.errors.join("; ")
        : JSON.stringify(payload);
      throw new Error(`UAPI ${moduleName}::${funcName} failed: ${errs}`);
    }
    return payload.data;
  }

  async function api2(moduleName, funcName, params = {}) {
    const query = new URLSearchParams({
      cpanel_jsonapi_apiversion: "2",
      cpanel_jsonapi_module: moduleName,
      cpanel_jsonapi_func: funcName,
      ...params,
    }).toString();
    const payload = await requestJson(`/json-api/cpanel?${query}`);
    const result = payload?.cpanelresult;
    if (!result || result.error) {
      throw new Error(
        `cPanel API 2 ${moduleName}::${funcName} failed: ${result?.error ?? JSON.stringify(payload)}`,
      );
    }
    const first = Array.isArray(result.data) ? result.data[0] : undefined;
    if (first && first.result === 0) {
      throw new Error(
        `cPanel API 2 ${moduleName}::${funcName} failed: ${first.reason ?? JSON.stringify(first)}`,
      );
    }
    return result.data;
  }

  async function listFiles(dir) {
    try {
      const data = await uapi("Fileman", "list_files", {
        dir,
        show_hidden: "1",
      });
      return Array.isArray(data) ? data : [];
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error);
      if (/does not exist|no such|not a directory/i.test(msg)) {
        return null;
      }
      throw error;
    }
  }

  async function deletePath(targetPath) {
    if (!useApi2Unlink) {
      try {
        await uapi("Fileman", "delete_file", { path: targetPath });
        return;
      } catch (error) {
        const msg = error instanceof Error ? error.message : String(error);
        if (!/could not find the function/i.test(msg)) {
          throw error;
        }
        useApi2Unlink = true;
      }
    }

    await api2("Fileman", "fileop", {
      op: "unlink",
      sourcefiles: targetPath,
      doubledecode: "0",
    });
  }

  async function uploadArchive(dir, filename, buffer) {
    const form = new FormData();
    form.set("dir", dir);
    form.set("overwrite", "1");
    form.set("permissions", "0600");
    form.set("file-0", new Blob([buffer], { type: "application/gzip" }), filename);
    return uapi("Fileman", "upload_files", {}, { method: "POST", body: form });
  }

  async function extractArchive(sourceFile, destDir) {
    return api2("Fileman", "fileop", {
      op: "extract",
      sourcefiles: sourceFile,
      destfiles: destDir,
      doubledecode: "0",
    });
  }

  return { listFiles, deletePath, uploadArchive, extractArchive };
}

function joinRemote(base, name) {
  return `${base.replace(/\/+$/, "")}/${name}`;
}

async function planSubdirCleanup(client, parentPath, preserveNames, deletePaths, preservedPaths) {
  const entries = (await client.listFiles(parentPath)) ?? [];
  for (const child of entries) {
    const childName = child.file;
    if (!childName || childName === "." || childName === "..") continue;
    const childPath = child.fullpath || joinRemote(parentPath, childName);
    if (preserveNames.has(childName)) {
      preservedPaths.push(childPath);
    } else {
      deletePaths.push(childPath);
    }
  }
}

async function planStaleCleanup(
  client,
  remoteDir,
  localRelFiles,
  localRelDirs,
  skipNames = new Set(),
) {
  const topEntries = await client.listFiles(remoteDir);
  const resolvedInitial = remoteDir.startsWith("/") ? remoteDir : null;
  if (!topEntries) {
    return { exists: false, resolvedDir: resolvedInitial, deletePaths: [], preservedPaths: [] };
  }

  let resolvedDir = resolvedInitial;
  const deletePaths = [];
  const preservedPaths = [];

  async function scanDir(currentPath, relPrefix, entries) {
    for (const entry of entries) {
      const name = entry.file;
      if (!name || name === "." || name === "..") continue;
      if (!relPrefix && !resolvedDir && entry.path?.startsWith("/")) {
        resolvedDir = entry.path.replace(/\/+$/, "");
      }
      if (!relPrefix && skipNames.has(name)) continue;

      const entryPath = entry.fullpath || joinRemote(currentPath, name);
      const relPath = relPrefix ? `${relPrefix}/${name}` : name;

      if (!relPrefix && PRESERVED_TOP_ENTRIES.has(name)) {
        preservedPaths.push(entryPath);
        continue;
      }

      if (!relPrefix && name === ".well-known" && entry.type === "dir") {
        await planSubdirCleanup(client, entryPath, PRESERVED_WELL_KNOWN, deletePaths, preservedPaths);
        continue;
      }

      if (relPrefix === "api" && PRESERVED_API_FILES.has(name)) {
        preservedPaths.push(entryPath);
        continue;
      }

      if (entry.type === "dir") {
        if (localRelDirs.has(relPath)) {
          const childEntries = (await client.listFiles(entryPath)) ?? [];
          await scanDir(entryPath, relPath, childEntries);
        } else {
          deletePaths.push(entryPath);
        }
        continue;
      }

      if (!localRelFiles.has(relPath)) {
        deletePaths.push(entryPath);
      }
    }
  }

  await scanDir(remoteDir, "", topEntries);
  return { exists: true, resolvedDir, deletePaths, preservedPaths };
}

async function main() {
  loadDotEnv();

  const args = new Set(process.argv.slice(2));
  const dryRun = args.has("--dry-run") || args.has("-n");
  const skipBuild = args.has("--skip-build");

  if (args.has("--help") || args.has("-h")) {
    console.log(`Usage: node scripts/deploy-cpanel.mjs [--dry-run|-n] [--skip-build]

Builds the app (unless --skip-build) and deploys dist/ to cPanel via HTTPS UAPI
(port 2083), deleting stale files while preserving api/config.php,
.well-known/acme-challenge, .well-known/pki-validation, cgi-bin, .cpanel,
error_log, and any legacy uploads/, fanart-data/, or streamers.json entries.

Required .env.local / .env / environment variables:
  CPANEL_HOST         cPanel host (or CPANEL_SSH_HOST)
  CPANEL_USER         cPanel username (or CPANEL_SSH_USER)
  CPANEL_API_TOKEN    cPanel API token (Security -> Manage API Tokens)
  CPANEL_REMOTE_DIR   Remote document root relative to home (e.g. naruto.hkayrad.tr)

Optional:
  CPANEL_PORT         cPanel HTTPS port (default: 2083)`);
    process.exit(0);
  }

  const host = (process.env.CPANEL_HOST || process.env.CPANEL_SSH_HOST || "").trim();
  const user = (process.env.CPANEL_USER || process.env.CPANEL_SSH_USER || "").trim();
  const token = (process.env.CPANEL_API_TOKEN || "").trim();
  const remoteDirRaw = (process.env.CPANEL_REMOTE_DIR || "").trim();
  const port = (process.env.CPANEL_PORT || "2083").trim();
  const baseUrlOverride = (process.env.CPANEL_BASE_URL || "").trim().replace(/\/+$/, "");

  const missing = [
    !host && !baseUrlOverride && "CPANEL_HOST",
    !user && "CPANEL_USER",
    !token && "CPANEL_API_TOKEN",
    !remoteDirRaw && "CPANEL_REMOTE_DIR",
  ].filter(Boolean);

  if (missing.length > 0) {
    console.error(
      `Missing required cPanel UAPI env var(s): ${missing.join(", ")}. See .env.example.`,
    );
    process.exit(1);
  }

  if (!/^\d+$/.test(port)) {
    console.error(`Invalid CPANEL_PORT: "${port}"`);
    process.exit(1);
  }

  const remoteDir = remoteDirRaw.replace(/\/+$/, "");
  if (!remoteDir || remoteDir === "/" || /[\r\n]/.test(remoteDir)) {
    console.error(`Refusing unsafe CPANEL_REMOTE_DIR: "${remoteDirRaw}"`);
    process.exit(1);
  }

  if (!skipBuild) {
    console.log("Running production build...");
    execFileSync("npm", ["run", "build"], { stdio: "inherit" });
  }

  const distDir = path.resolve(process.cwd(), "dist");
  // dist/api is maintained manually (vite build does not copy public/api),
  // so every endpoint the site needs must be checked here — a missing one
  // fails the deploy instead of 404ing in production (#39).
  const requiredApiFiles = [
    "bootstrap.php",
    "fanart.php",
    "screenshots.php",
    "ai-images.php",
    "videos.php",
    "clips.php",
    "cards.php",
    "video-mirror.php",
    "media-move.php",
    "twitch.php",
    "credits.php",
  ];
  const missingApiFiles = requiredApiFiles.filter(
    (file) => !fs.existsSync(path.join(distDir, "api", file)),
  );
  if (!fs.existsSync(path.join(distDir, "index.html")) ||
    !fs.existsSync(path.join(distDir, ".htaccess")) ||
    missingApiFiles.length > 0
  ) {
    console.error(
      `dist/index.html, dist/.htaccess, or dist/api/${missingApiFiles.join(", ") || "fanart.php"} is missing. Run \`npm run build\` and sync public/api into dist/api before deploying.`,
    );
    process.exit(1);
  }

  const baseUrl = baseUrlOverride || `https://${host}:${port}`;
  const client = createCpanelClient({ baseUrl, user, token });
  const localFiles = listLocalFiles(distDir);
  const localRelFiles = new Set(localFiles.map((f) => f.replace(/^\.\//, "")));
  const localRelDirs = new Set();
  for (const rel of localRelFiles) {
    let dir = path.posix.dirname(rel);
    while (dir && dir !== ".") {
      localRelDirs.add(dir);
      dir = path.posix.dirname(dir);
    }
  }

  if (dryRun) {
    console.log(`[DRY RUN] Inspecting ${baseUrl} (${remoteDir}/)...`);
    const plan = await planStaleCleanup(client, remoteDir, localRelFiles, localRelDirs);
    console.log(`Files to pack & upload (${localFiles.length}):`);
    for (const file of localFiles) console.log(`  + ${file}`);
    console.log(
      plan.exists
        ? `Stale remote entries to delete after extract (${plan.deletePaths.length}):`
        : `Remote directory "${remoteDir}" does not exist yet (nothing to delete).`,
    );
    for (const p of plan.deletePaths) console.log(`  - ${p}`);
    console.log(
      `Preserved entries found (${plan.preservedPaths.length}): ${plan.preservedPaths.join(", ") || "(none present)"}`,
    );
    // Configured-but-absent preservation entries (#39): the new stores do not
    // exist on the remote yet, so the found-list cannot show them — report
    // the configured names the deploy will protect once they appear.
    const absentPreserved = [...PRESERVED_TOP_ENTRIES, ...PRESERVED_API_FILES].filter(
      (name) => !plan.preservedPaths.some((p) => p.endsWith(`/${name}`)),
    );
    if (absentPreserved.length > 0) {
      console.log(
        `Preserved entries not on remote yet (protected once created): ${absentPreserved.join(", ")}`,
      );
    }
    return;
  }

  const archiveName = `.artline-deploy-${Date.now()}.tar.gz`;
  console.log(`Packing ${localFiles.length} files from dist/ into ${archiveName}...`);
  const packed = spawnSync(
    "tar",
    [
      "-C",
      distDir,
      "--exclude=./api/config.php",
      "--exclude=./streamers.json",
      "--mode=u+rwX,go+rX,go-w",
      "-czf",
      "-",
      ".",
    ],
    { maxBuffer: 128 * 1024 * 1024 },
  );
  if (packed.error || packed.status !== 0) {
    throw new Error(
      `Failed to create tar archive: ${packed.error?.message ?? packed.stderr?.toString()}`,
    );
  }

  console.log(`Uploading archive (${(packed.stdout.length / 1024 / 1024).toFixed(2)} MiB) to ${remoteDir}/...`);
  const uploadData = await client.uploadArchive(remoteDir, archiveName, packed.stdout);
  const firstUpload = uploadData?.uploads?.[0];
  if (firstUpload && firstUpload.status === 0) {
    throw new Error(`Upload failed: ${firstUpload.reason ?? JSON.stringify(firstUpload)}`);
  }
  const uploadedPath =
    firstUpload?.fullpath ||
    (firstUpload?.path
      ? firstUpload.path.endsWith(`/${archiveName}`)
        ? firstUpload.path
        : joinRemote(firstUpload.path, archiveName)
      : joinRemote(remoteDir, archiveName));

  let extractDestDir = remoteDir.startsWith("/")
    ? remoteDir
    : uploadedPath.startsWith("/") && uploadedPath.endsWith(`/${archiveName}`)
      ? path.posix.dirname(uploadedPath)
      : null;

  if (!extractDestDir) {
    const prePlan = await planStaleCleanup(
      client,
      remoteDir,
      localRelFiles,
      localRelDirs,
      new Set([archiveName]),
    );
    extractDestDir = prePlan.resolvedDir;
  }

  if (!extractDestDir || !extractDestDir.startsWith("/")) {
    throw new Error(
      `Could not resolve absolute remote path for "${remoteDir}" before extracting.`,
    );
  }

  // Extract first so live PHP files (like api/bootstrap.php) and index.html are
  // overwritten in place instead of disappearing during sequential API deletes.
  console.log(`Extracting ${archiveName} into ${extractDestDir}/...`);
  await client.extractArchive(uploadedPath, extractDestDir);

  console.log(`Cleaning up ${archiveName}...`);
  await client.deletePath(uploadedPath);

  const postPlan = await planStaleCleanup(
    client,
    remoteDir,
    localRelFiles,
    localRelDirs,
    new Set([archiveName]),
  );
  console.log(`Removing ${postPlan.deletePaths.length} stale remote item(s)...`);
  for (const targetPath of postPlan.deletePaths) {
    await client.deletePath(targetPath);
  }

  console.log(`Deployed ${localFiles.length} files to ${baseUrl} (${remoteDir}/).`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
