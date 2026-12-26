#!/usr/bin/env node
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const rootDir = process.cwd();
const arg = process.argv.find((a) => a.startsWith('--target='));
const targetMode = arg ? arg.split('=')[1] : 'source';

function fail(msg) {
  console.error(`[validate-template-assets] ERROR: ${msg}`);
  process.exit(1);
}

function checkMagicSignature(buf, ext) {
  if (buf.length < 12) return { ok: false, reason: 'File smaller than 12 bytes' };
  const asciiHead = buf.subarray(0, 64).toString('utf8');
  if (asciiHead.startsWith('version https://git-lfs.github.com/spec/v1')) {
    return { ok: false, reason: 'Git LFS pointer detected instead of actual binary media' };
  }
  if (/^\s*<!doctype html|^\s*<html/i.test(asciiHead)) {
    return { ok: false, reason: 'HTML document detected instead of binary media' };
  }
  if (ext === '.png') {
    const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    return buf.subarray(0, 8).equals(sig)
      ? { ok: true }
      : { ok: false, reason: 'Invalid PNG magic bytes' };
  }
  if (ext === '.webp') {
    const riff = buf.subarray(0, 4).toString('ascii') === 'RIFF';
    const webp = buf.subarray(8, 12).toString('ascii') === 'WEBP';
    return riff && webp
      ? { ok: true }
      : { ok: false, reason: 'Invalid WebP RIFF/WEBP signature' };
  }
  if (ext === '.mp4') {
    const ftyp = buf.subarray(4, 8).toString('ascii') === 'ftyp';
    return ftyp
      ? { ok: true }
      : { ok: false, reason: 'Invalid MP4 ftyp box signature' };
  }
  return { ok: false, reason: `Unsupported extension: ${ext}` };
}

function extractManifestAndRegistry() {
  const manifestPath = path.resolve(rootDir, 'public/assets/salikram/manifest.json');
  if (!fs.existsSync(manifestPath)) fail(`Missing manifest file: ${manifestPath}`);
  let manifestText;
  let manifestJson;
  try {
    manifestText = fs.readFileSync(manifestPath, 'utf8');
    manifestJson = JSON.parse(manifestText);
  } catch (err) {
    fail(`Invalid JSON in manifest.json: ${String(err)}`);
  }

  const registryPath = path.resolve(rootDir, 'src/shared/salikramTemplateAssets.ts');
  if (!fs.existsSync(registryPath)) fail(`Missing registry file: ${registryPath}`);
  const registryText = fs.readFileSync(registryPath, 'utf8');

  const manifestRawMatches = manifestText.match(/\/assets\/salikram\/[A-Za-z0-9._\-/]+/g) || [];
  const manifestUnique = [...new Set(manifestRawMatches)].sort();

  const registryMatches = registryText.match(/\/assets\/salikram\/[A-Za-z0-9._\-/]+/g) || [];
  const registryUnique = [...new Set(registryMatches)].sort();

  if (manifestUnique.length !== 50) {
    fail(`manifest.json must reference 50 unique media files, found ${manifestUnique.length}`);
  }
  if (registryUnique.length !== 50) {
    fail(`salikramTemplateAssets.ts must reference 50 unique media files, found ${registryUnique.length}`);
  }
  for (const url of registryUnique) {
    if (!manifestUnique.includes(url)) {
      fail(`Registry asset missing from manifest.json: ${url}`);
    }
  }
  for (const url of manifestUnique) {
    if (!registryUnique.includes(url)) {
      fail(`Manifest asset missing from salikramTemplateAssets.ts: ${url}`);
    }
  }
  if (String(manifestJson?.assetsBase || '') !== '/assets/salikram') {
    fail(`manifest.json assetsBase must equal "/assets/salikram"`);
  }

  return registryUnique;
}

function validateDirectory(baseDirName, expectedUrls) {
  const baseDir = path.resolve(rootDir, baseDirName);
  const salikramDir = path.join(baseDir, 'assets', 'salikram');
  if (!fs.existsSync(salikramDir)) {
    fail(`Missing asset directory: ${salikramDir}`);
  }

  const manifestOnTarget = path.join(salikramDir, 'manifest.json');
  if (!fs.existsSync(manifestOnTarget) || fs.statSync(manifestOnTarget).size === 0) {
    fail(`Missing or empty manifest.json in ${salikramDir}`);
  }

  const seenHashes = new Set();
  const seenResolvedPaths = new Set();
  let totalBytes = 0;

  for (const url of expectedUrls) {
    const rel = url.replace(/^\/+/, '');
    const fullPath = path.resolve(baseDir, rel);
    if (!fullPath.startsWith(salikramDir + path.sep)) {
      fail(`Path escaped assets/salikram root: ${url}`);
    }
    if (seenResolvedPaths.has(fullPath)) {
      fail(`Duplicate resolved asset path: ${fullPath}`);
    }
    seenResolvedPaths.add(fullPath);

    if (!fs.existsSync(fullPath)) {
      fail(`Missing required asset in ${baseDirName}/: ${url}`);
    }
    const stat = fs.lstatSync(fullPath);
    if (stat.isSymbolicLink() || !stat.isFile()) {
      fail(`Asset must be an ordinary file (not symlink/dir): ${fullPath}`);
    }
    if (stat.size <= 0) {
      fail(`Empty asset file (0 bytes): ${fullPath}`);
    }

    const buf = fs.readFileSync(fullPath);
    const ext = path.extname(fullPath).toLowerCase();
    const sig = checkMagicSignature(buf, ext);
    if (!sig.ok) {
      fail(`${sig.reason}: ${url}`);
    }

    const digest = crypto.createHash('sha256').update(buf).digest('hex');
    if (seenHashes.has(digest)) {
      fail(`Duplicate binary content detected for ${url} in ${baseDirName}/`);
    }
    seenHashes.add(digest);
    totalBytes += buf.length;
  }

  // Ensure no unregistered/stray files exist inside assets/salikram
  const expectedSet = new Set(expectedUrls);
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile()) {
        const relUrl = '/' + path.relative(baseDir, full).replace(/\\/g, '/');
        if (relUrl === '/assets/salikram/manifest.json') continue;
        if (!expectedSet.has(relUrl)) {
          fail(`Unregistered stray file inside ${baseDirName}/assets/salikram/: ${relUrl}`);
        }
      }
    }
  }
  walk(salikramDir);

  if (baseDirName === 'dist') {
    const assetsIgnorePath = path.join(baseDir, '.assetsignore');
    if (fs.existsSync(assetsIgnorePath)) {
      const lines = fs
        .readFileSync(assetsIgnorePath, 'utf8')
        .split(/\r?\n/)
        .map((l) => l.trim());
      if (lines.includes('salikram/') || lines.includes('assets/salikram/') || lines.includes('/assets/salikram/')) {
        fail(`dist/.assetsignore excludes permanent salikram assets`);
      }
    }
  }

  console.log(
    `[validate-template-assets] ${baseDirName}: OK (${expectedUrls.length} verified media files + manifest.json, ${totalBytes} bytes, 0 missing, 0 duplicates)`
  );
}

const urls = extractManifestAndRegistry();
if (targetMode === 'source' || targetMode === 'both') {
  validateDirectory('public', urls);
}
if (targetMode === 'dist' || targetMode === 'both') {
  validateDirectory('dist', urls);
}
if (!['source', 'dist', 'both'].includes(targetMode)) {
  fail(`Unknown --target value: ${targetMode}`);
}
