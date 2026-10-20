import { mockIPC } from '@tauri-apps/api/mocks';

// An in-memory stand-in for tauri-plugin-store, answering the IPC commands
// that LazyStore sends. `others` answers every other command, since a test
// has only one IPC handler.
export function fakeStore(
  initial: Record<string, unknown> = {},
  others: (cmd: string, args?: unknown) => unknown = () => undefined,
) {
  const data = new Map<string, unknown>(Object.entries(initial));
  const saves: Record<string, unknown>[] = [];
  const paths: string[] = [];
  const failing = { load: false, save: false };

  mockIPC((cmd, args) => {
    const a = (args ?? {}) as Record<string, unknown>;
    switch (cmd) {
      case 'plugin:store|load':
        paths.push(a.path as string);
        if (failing.load) throw new Error('The settings file is unreadable');
        return 1;
      case 'plugin:store|get':
        return [data.get(a.key as string) ?? null, data.has(a.key as string)];
      case 'plugin:store|set':
        data.set(a.key as string, a.value);
        return null;
      case 'plugin:store|save':
        if (failing.save) throw new Error('The disk is full');
        saves.push(Object.fromEntries(data));
        return null;
      default:
        return others(cmd, args);
    }
  });

  return { data, saves, paths, failing };
}
