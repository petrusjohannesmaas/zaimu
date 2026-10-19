export async function settle() {
  await browser.waitUntil(() => browser.execute(() => document.getAnimations().length === 0), {
    timeout: 5_000,
    timeoutMsg: 'Animations were still running after 5 s',
  });
}

// Calls a backend command through the real app, the way the screens do.
export async function backend<T = unknown>(command: string, args: Record<string, unknown> = {}): Promise<T> {
  return (await browser.tauri.execute(
    async ({ core }, cmd, cmdArgs) => core.invoke(cmd, cmdArgs),
    command,
    args,
  )) as T;
}

// Opens a page from the sidebar.
export async function openPage(name: string) {
  await $(`aside button[aria-label="${name}"]`).click();
  await browser.waitUntil(
    () => browser.execute((wanted) => document.querySelector('[data-testid="content-panel"] h1')?.textContent?.trim() === wanted, name),
    { timeout: 5_000, timeoutMsg: `The ${name} page did not open` },
  );
}

export async function openAppearance() {
  await openPage('Settings');
  await $('nav[aria-label="Settings sections"] button=Appearance').click();
}

// Resolves a CSS colour expression, such as var(--accent-bg), to the rgb()
// string the webview computes for it.
export async function resolveColour(expression: string): Promise<string> {
  return browser.execute((value) => {
    const probe = document.createElement('span');
    probe.style.color = value;
    document.body.append(probe);
    const colour = getComputedStyle(probe).color;
    probe.remove();
    return colour;
  }, expression);
}

// Converts the browser's rgb()/rgba() string to a lower-case hex.
export function toHex(colour: string): string {
  const [red, green, blue] = colour.match(/\d+/g)!.slice(0, 3).map(Number);
  return `#${[red, green, blue].map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}
