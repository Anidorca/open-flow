import fs from 'node:fs';
import path from 'node:path';
import { app } from 'electron';

export const MIN_WHISPER_MODEL_BYTES = 20_000_000; // Smallest valid GGML whisper model (tiny ~39 MB)
export const MIN_GGUF_MODEL_BYTES = 50_000_000; // Smallest valid quantized Qwen GGUF (~250+ MB)

function isExecutableFile(candidatePath: string): boolean {
  try {
    const stat = fs.statSync(candidatePath);
    if (!stat.isFile()) {
      return false;
    }
    fs.accessSync(candidatePath, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

export function hasFileMagicHeader(filePath: string, magicAscii: string): boolean {
  let fd: number | null = null;
  try {
    const expected = Buffer.from(magicAscii, 'ascii');
    const buf = Buffer.alloc(expected.length);
    fd = fs.openSync(filePath, 'r');
    const bytesRead = fs.readSync(fd, buf, 0, expected.length, 0);
    return bytesRead === expected.length && buf.equals(expected);
  } catch {
    return false;
  } finally {
    if (fd !== null) {
      try {
        fs.closeSync(fd);
      } catch {
        // Ignore close errors.
      }
    }
  }
}

/**
 * Validates that a Whisper GGML model file exists, is at least `minBytes`,
 * and starts with the little-endian GGML magic header (`lmgg`).
 */
export function isValidWhisperModelFile(
  candidatePath: string,
  minBytes: number = MIN_WHISPER_MODEL_BYTES,
): boolean {
  try {
    const stat = fs.statSync(candidatePath);
    if (!stat.isFile() || stat.size < minBytes) {
      return false;
    }
    return hasFileMagicHeader(candidatePath, 'lmgg');
  } catch {
    return false;
  }
}

/**
 * Validates that a local GGUF model file exists, falls within `[minBytes, maxBytes)`,
 * and starts with the `GGUF` magic header. Returns its file size in bytes or `null`.
 */
export function getValidGgufModelSize(
  candidatePath: string,
  maxBytes: number,
  minBytes: number = MIN_GGUF_MODEL_BYTES,
): number | null {
  try {
    const stat = fs.statSync(candidatePath);
    if (!stat.isFile() || stat.size < minBytes || stat.size >= maxBytes) {
      return null;
    }
    if (!hasFileMagicHeader(candidatePath, 'GGUF')) {
      return null;
    }
    return stat.size;
  } catch {
    return null;
  }
}

/**
 * Returns candidate paths for a bundled local AI binary (`whisper-server`, `whisper-cli`,
 * or `llama-server`) packaged inside `Contents/Resources/local-runtime/bin/` (production)
 * or `<repo>/native/local-runtime/bin/` (development), ordered by highest priority first.
 */
export function getBundledLocalRuntimeBinaryCandidates(
  binaryName: string,
  options?: { resourcesPath?: string; appPath?: string },
): string[] {
  const cleanName = binaryName.trim();
  if (!cleanName) {
    return [];
  }

  const candidates: string[] = [];
  const hasExplicitOverrides = Boolean(options?.resourcesPath?.trim() || options?.appPath?.trim());

  const resourcesPath =
    options?.resourcesPath?.trim() ||
    (typeof process.resourcesPath === 'string' ? process.resourcesPath.trim() : '');
  if (resourcesPath) {
    candidates.push(path.join(resourcesPath, 'local-runtime', 'bin', cleanName));
  }

  let isPackaged = false;
  try {
    isPackaged = Boolean(app?.isPackaged);
  } catch {
    isPackaged = false;
  }

  // Only inspect development workspace paths when running unpackaged (never trust CWD in packaged app).
  if (!isPackaged) {
    let appPath = options?.appPath?.trim() || '';
    if (!appPath && !hasExplicitOverrides) {
      try {
        if (typeof app?.getAppPath === 'function') {
          appPath = app.getAppPath()?.trim() || '';
        }
      } catch {
        // Ignore when Electron app is unavailable (e.g. unit tests).
      }
    }
    if (appPath) {
      candidates.push(path.join(appPath, 'native', 'local-runtime', 'bin', cleanName));
    }
    if (!hasExplicitOverrides) {
      candidates.push(path.resolve(process.cwd(), 'native', 'local-runtime', 'bin', cleanName));
    }
  }

  return Array.from(new Set(candidates));
}

/**
 * Resolves a local runtime binary, checking the app-bundled self-contained runtime FIRST
 * (so Open Flow works on any Apple Silicon Mac without Homebrew) before falling back to
 * system/Homebrew candidates and PATH.
 */
export function discoverLocalRuntimeBinary(
  binaryName: string,
  fallbackCandidates: readonly string[],
  options?: {
    includeBundled?: boolean;
    resourcesPath?: string;
    appPath?: string;
  },
): string | null {
  const orderedCandidates: string[] = [];
  if (options?.includeBundled !== false) {
    orderedCandidates.push(
      ...getBundledLocalRuntimeBinaryCandidates(binaryName, {
        resourcesPath: options?.resourcesPath,
        appPath: options?.appPath,
      }),
    );
  }
  orderedCandidates.push(...fallbackCandidates);

  const seen = new Set<string>();
  for (const rawCandidate of orderedCandidates) {
    const candidate = rawCandidate.trim();
    if (!candidate || seen.has(candidate)) {
      continue;
    }
    seen.add(candidate);

    if (candidate.includes('/') || candidate.includes(path.sep)) {
      if (isExecutableFile(candidate)) {
        return candidate;
      }
      continue;
    }

    const pathEntries = (process.env.PATH ?? '').split(path.delimiter).filter(Boolean);
    for (const dir of pathEntries) {
      const resolved = path.join(dir, candidate);
      if (isExecutableFile(resolved)) {
        return resolved;
      }
    }
  }
  return null;
}
