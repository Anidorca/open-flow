#!/usr/bin/env node
/**
 * Bundles self-contained macOS 13.0+ Apple Silicon (`arm64`) local AI executables
 * (`whisper-server`, `whisper-cli`, `llama-server`) with embedded Metal GPU + Accelerate BLAS
 * into `native/local-runtime/bin/` so Open Flow works 100% locally on ANY Apple Silicon Mac
 * running macOS 13 Ventura, 14 Sonoma, 15 Sequoia, or 26 Tahoe — with ZERO Homebrew,
 * ZERO external dylibs, and ZERO Terminal setup.
 */

import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(__dirname, '..');
const prebuiltDir = path.join(projectRoot, 'native', 'prebuilt-macos13-arm64');
const outRoot = path.join(projectRoot, 'native', 'local-runtime');
const outBin = path.join(outRoot, 'bin');

const MAX_ALLOWED_MINOS = 13.0;
const REQUIRED_BINARIES = ['whisper-server', 'whisper-cli', 'llama-server'];
const SIGN_IDENTITY =
  process.env.OPENFLOW_SIGN_IDENTITY ||
  'Apple Development: email@anidhodzic.com (7CRJ4QT36L)';

function run(cmd, args, options = {}) {
  return execFileSync(cmd, args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    ...options,
  });
}

function isSystemLib(dep) {
  return dep.startsWith('/System/') || dep.startsWith('/usr/lib/');
}

function getOtoolDeps(filePath) {
  const out = run('otool', ['-L', filePath]);
  const lines = out.split('\n').slice(1);
  const deps = [];
  for (const raw of lines) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const dep = trimmed.split(/\s+\(/)[0]?.trim();
    if (dep) deps.push(dep);
  }
  return deps;
}

function getMachOMinOs(filePath) {
  const out = run('otool', ['-l', filePath]);
  const match = out.match(/cmd LC_BUILD_VERSION[\s\S]*?minos\s+(\d+\.\d+)/);
  if (!match) {
    return null;
  }
  return Number.parseFloat(match[1]);
}

function canUseDeveloperCert() {
  try {
    const out = run('security', ['find-identity', '-v', '-p', 'codesigning']);
    return out.includes(SIGN_IDENTITY);
  } catch {
    return false;
  }
}

function findStaticSourceBinary(name) {
  const candidates = [
    path.join(prebuiltDir, name),
    path.join('/tmp/of-native-build/whisper-build/bin', name),
    path.join('/tmp/of-native-build/llama-build/bin', name),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      return candidate;
    }
  }
  return null;
}

function main() {
  if (process.platform !== 'darwin') {
    console.log('[bundle-local-engines] Skipping on non-macOS platform.');
    return;
  }

  fs.rmSync(outRoot, { recursive: true, force: true });
  fs.mkdirSync(outBin, { recursive: true });

  const bundledPaths = [];
  for (const name of REQUIRED_BINARIES) {
    const src = findStaticSourceBinary(name);
    if (!src) {
      throw new Error(
        `Missing macOS 13.0 static binary "${name}". Expected in ${prebuiltDir} (build whisper.cpp & llama.cpp with -DCMAKE_OSX_DEPLOYMENT_TARGET=13.0 -DBUILD_SHARED_LIBS=OFF).`,
      );
    }

    const dest = path.join(outBin, name);
    fs.copyFileSync(src, dest);
    fs.chmodSync(dest, 0o755);

    // Verify 100% static (only /System/ and /usr/lib/ dependencies)
    const deps = getOtoolDeps(dest);
    const nonSystem = deps.filter((dep) => !isSystemLib(dep));
    if (nonSystem.length > 0) {
      throw new Error(
        `Binary "${name}" has non-system dynamic dependencies:\n  ${nonSystem.join('\n  ')}`,
      );
    }

    // Verify macOS deployment target <= 13.0 so Ventura/Sonoma/Sequoia/Tahoe all run cleanly
    const minos = getMachOMinOs(dest);
    if (minos === null || minos > MAX_ALLOWED_MINOS) {
      throw new Error(
        `Binary "${name}" requires macOS ${minos ?? 'unknown'} (max allowed: ${MAX_ALLOWED_MINOS.toFixed(1)}). Rebuild with -DCMAKE_OSX_DEPLOYMENT_TARGET=13.0.`,
      );
    }

    bundledPaths.push({ name, dest, minos });
  }

  const identity = canUseDeveloperCert() ? SIGN_IDENTITY : '-';
  let totalBytes = 0;
  for (const entry of bundledPaths) {
    run('codesign', ['--force', '--sign', identity, entry.dest]);
    totalBytes += fs.statSync(entry.dest).size;
  }

  console.log(
    `[bundle-local-engines] Bundled ${bundledPaths.length} static macOS 13.0+ arm64 binaries ` +
      `(${bundledPaths.map((e) => `${e.name}[minos=${e.minos.toFixed(1)}]`).join(', ')}, ` +
      `${(totalBytes / (1024 * 1024)).toFixed(1)} MB) signed with "${identity}".`,
  );
}

main();
