import { existsSync, readFileSync } from 'node:fs';
import { builtinModules, createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig, type PluginOption, type UserConfig } from 'vite';

const configDir = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

interface PackageManifest {
  type?: string;
  dependencies?: Record<string, string>;
}

function readPackageManifest(): PackageManifest {
  const pkgPath = resolve(configDir, 'package.json');
  if (!existsSync(pkgPath)) {
    return {};
  }
  try {
    return JSON.parse(readFileSync(pkgPath, 'utf-8')) as PackageManifest;
  } catch {
    return {};
  }
}

function resolveFirstExisting(candidates: string[]): string {
  return candidates.find((candidate) => existsSync(candidate)) ?? candidates[0];
}

function getSharedAliases(): Record<string, string> {
  return {
    '@': resolve(configDir, 'src'),
    '@main': resolve(configDir, 'src/main'),
    '@preload': resolve(configDir, 'src/preload'),
    '@renderer': resolve(configDir, 'src/renderer'),
    '@hub': resolve(configDir, 'src/renderer/hub'),
    '@overlay': resolve(configDir, 'src/renderer/overlay'),
    '@shared': resolve(configDir, 'src/shared'),
  };
}

function getNodeExternals(pkg: PackageManifest): string[] {
  const nodeBuiltins = builtinModules.flatMap((mod) => [mod, `node:${mod}`]);
  const runtimeDeps = Object.keys(pkg.dependencies ?? {});
  return Array.from(new Set(['electron', ...nodeBuiltins, ...runtimeDeps]));
}

function createElectronProcessViteConfig(
  outSubdir: 'main' | 'preload',
  entryFileName: string,
  command: 'build' | 'serve',
  pkg: PackageManifest,
  target: string,
): UserConfig {
  return {
    resolve: {
      alias: getSharedAliases(),
    },
    build: {
      outDir: resolve(configDir, 'dist', outSubdir),
      emptyOutDir: true,
      sourcemap: true,
      minify: command === 'build',
      target,
      rollupOptions: {
        external: getNodeExternals(pkg),
        output: {
          entryFileNames: entryFileName,
        },
      },
    },
  };
}

function createMainConfig(
  command: 'build' | 'serve',
  pkg: PackageManifest,
): UserConfig {
  const isModulePkg = pkg.type === 'module';
  const entry = resolveFirstExisting([
    resolve(configDir, 'src/main/index.ts'),
    resolve(configDir, 'src/main/main.ts'),
  ]);
  const baseConfig = createElectronProcessViteConfig(
    'main',
    'index.js',
    command,
    pkg,
    'node20',
  );

  return {
    ...baseConfig,
    build: {
      ...baseConfig.build,
      lib: {
        entry,
        formats: [isModulePkg ? 'es' : 'cjs'],
      },
    },
  };
}

function createPreloadConfig(
  command: 'build' | 'serve',
  pkg: PackageManifest,
): UserConfig {
  const isModulePkg = pkg.type === 'module';
  const entry = resolveFirstExisting([
    resolve(configDir, 'src/preload/index.ts'),
    resolve(configDir, 'src/preload/preload.ts'),
  ]);
  const baseConfig = createElectronProcessViteConfig(
    'preload',
    isModulePkg ? 'index.cjs' : 'index.js',
    command,
    pkg,
    'es2022',
  );

  return {
    ...baseConfig,
    build: {
      ...baseConfig.build,
      lib: {
        entry,
        formats: ['cjs'],
      },
    },
  };
}

function tryLoadElectronPlugin(
  command: 'build' | 'serve',
  pkg: PackageManifest,
): PluginOption | null {
  if (process.env.DISABLE_ELECTRON_PLUGIN === '1') {
    return null;
  }

  try {
    const loaded = require('vite-plugin-electron/simple') as
      | ((options: {
          main: { entry: string; vite: UserConfig };
          preload: { input: string; vite: UserConfig };
        }) => PluginOption)
      | {
          default: (options: {
            main: { entry: string; vite: UserConfig };
            preload: { input: string; vite: UserConfig };
          }) => PluginOption;
        };
    const electronSimple =
      typeof loaded === 'function' ? loaded : loaded.default;

    if (typeof electronSimple !== 'function') {
      return null;
    }

    const isModulePkg = pkg.type === 'module';
    const mainEntry = resolveFirstExisting([
      resolve(configDir, 'src/main/index.ts'),
      resolve(configDir, 'src/main/main.ts'),
    ]);
    const preloadEntry = resolveFirstExisting([
      resolve(configDir, 'src/preload/index.ts'),
      resolve(configDir, 'src/preload/preload.ts'),
    ]);

    return electronSimple({
      main: {
        entry: mainEntry,
        vite: createElectronProcessViteConfig(
          'main',
          'index.js',
          command,
          pkg,
          'node20',
        ),
      },
      preload: {
        input: preloadEntry,
        vite: createElectronProcessViteConfig(
          'preload',
          isModulePkg ? 'index.cjs' : 'index.js',
          command,
          pkg,
          'es2022',
        ),
      },
    });
  } catch {
    return null;
  }
}

function createClientBaseConfig(
  command: 'build' | 'serve',
  root: string,
  plugins: PluginOption[],
  outDir: string,
  input: Record<string, string>,
  publicDir?: string | false,
): UserConfig {
  return {
    root,
    base: './',
    ...(publicDir !== undefined ? { publicDir } : {}),
    clearScreen: false,
    plugins,
    resolve: {
      alias: getSharedAliases(),
    },
    dev: {
      sourcemap: {
        js: true,
        css: true,
      },
    },
    server: {
      port: 5173,
      strictPort: true,
    },
    build: {
      outDir,
      emptyOutDir: true,
      sourcemap: command === 'serve',
      target: 'es2022',
      rollupOptions: {
        input,
      },
    },
  };
}

function createRendererConfig(
  command: 'build' | 'serve',
  mode: string,
  pkg: PackageManifest,
): UserConfig {
  const isTest = mode === 'test' || Boolean(process.env.VITEST);
  const rendererDir = resolve(configDir, 'src/renderer');
  const hubEntry = resolveFirstExisting([
    resolve(rendererDir, 'hub/index.html'),
    resolve(rendererDir, 'hub.html'),
    resolve(configDir, 'hub.html'),
  ]);
  const overlayEntry = resolveFirstExisting([
    resolve(rendererDir, 'overlay/index.html'),
    resolve(rendererDir, 'overlay.html'),
    resolve(configDir, 'overlay.html'),
  ]);

  const useRendererAsRoot =
    !isTest &&
    hubEntry.startsWith(rendererDir) &&
    overlayEntry.startsWith(rendererDir);

  const plugins: PluginOption[] = [react()];
  if (!isTest) {
    const electronPlugin = tryLoadElectronPlugin(command, pkg);
    if (electronPlugin) {
      plugins.push(electronPlugin);
    }
  }

  return createClientBaseConfig(
    command,
    useRendererAsRoot ? rendererDir : configDir,
    plugins,
    resolve(configDir, 'dist/renderer'),
    {
      hub: hubEntry,
      overlay: overlayEntry,
    },
  );
}

function createWebConfig(command: 'build' | 'serve'): UserConfig {
  const rendererDir = resolve(configDir, 'src/renderer');
  const hubEntry = resolveFirstExisting([
    resolve(rendererDir, 'web/index.html'),
    resolve(rendererDir, 'hub/index.html'),
    resolve(rendererDir, 'hub.html'),
    resolve(configDir, 'hub.html'),
  ]);
  const publicCandidate = resolve(configDir, 'public');

  return {
    ...createClientBaseConfig(
      command,
      dirname(hubEntry),
      [react()],
      resolve(configDir, 'dist-web'),
      {
        index: hubEntry,
      },
      existsSync(publicCandidate) ? publicCandidate : false,
    ),
    preview: {
      port: 4173,
      strictPort: true,
    },
  };
}

export default defineConfig(({ command, mode }) => {
  const pkg = readPackageManifest();
  const buildTarget =
    process.env.BUILD_TARGET ??
    (mode === 'main' ||
    mode === 'preload' ||
    mode === 'renderer' ||
    mode === 'web'
      ? mode
      : 'renderer');

  if (buildTarget === 'main') {
    return createMainConfig(command, pkg);
  }

  if (buildTarget === 'preload') {
    return createPreloadConfig(command, pkg);
  }

  if (buildTarget === 'web') {
    return createWebConfig(command);
  }

  return createRendererConfig(command, mode, pkg);
});
