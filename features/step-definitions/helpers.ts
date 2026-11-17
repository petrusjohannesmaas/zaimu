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

// Opens Settings and one of its tabs: appearance, unique (Categories), info,
// profile or data.
export async function openSettingsSection(id: string) {
  await openPage('Settings');
  await $(`[data-testid="settings-tab-${id}"]`).click();
}

export async function openAppearance() {
  await openSettingsSection('appearance');
}

// A native <select> ignores a WebDriver click on its <option> in WebKitGTK, so
// set the value and send the change event a real choice sends. Svelte's
// binding and the app's own handlers both listen for it.
export async function chooseOption(testid: string, value: string) {
  await browser.execute(
    (id, wanted) => {
      let scope: ParentNode = document;
      if (id.startsWith('entry-')) {
        const forms = [...document.querySelectorAll<HTMLElement>('[data-testid="entry-form"]')].filter(
          (form) => form.getClientRects().length > 0,
        );
        if (forms.length > 0) scope = forms[forms.length - 1];
      }
      const select = scope.querySelector(`[data-testid="${id}"]`) as HTMLSelectElement | null;
      if (!select) throw new Error(`No select called ${id}`);
      select.value = wanted;
      select.dispatchEvent(new Event('change', { bubbles: true }));
    },
    testid,
    value,
  );
}

// The option value of a select, such as "need".
export async function selectValue(testid: string): Promise<string> {
  return (await $(`[data-testid="${testid}"]`)).getValue();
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

// The visible element with a test id. A closing dialog can stay in the DOM for
// a moment, so a second open must write to the visible one.
export async function visible(testid: string) {
  const elements = await $$(`[data-testid="${testid}"]`);
  for (const element of elements) {
    if (await element.isDisplayed()) return element;
  }
  return null;
}

// True when no element with the test id is on screen. Uses the DOM's own layout
// answer rather than WebDriver's visibility, which is flaky for a closing
// dialog.
export async function gone(testid: string): Promise<boolean> {
  return browser.execute((id) => {
    const elements = [...document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)];
    return elements.every((element) => element.getClientRects().length === 0);
  }, testid);
}

// True when an open dialog with the test id shows an error.
export async function showsError(testid: string, errorTestId: string): Promise<boolean> {
  return browser.execute(
    (id, errorId) => {
      const forms = [...document.querySelectorAll<HTMLElement>(`[data-testid="${id}"]`)].filter(
        (element) => element.getClientRects().length > 0,
      );
      return forms.some((form) => form.querySelector(`[data-testid="${errorId}"]`) !== null);
    },
    testid,
    errorTestId,
  );
}

// Sets a field inside the visible form. WebKitGTK's WebDriver setValue updates
// the DOM without Svelte seeing it, so set the value and send the events a
// keystroke sends.
export async function setField(formTestId: string, testid: string, value: string) {
  await browser.waitUntil(
    () =>
      browser.execute(
        (form, id) => {
          const forms = [...document.querySelectorAll<HTMLElement>(`[data-testid="${form}"]`)].filter(
            (item) => item.getClientRects().length > 0,
          );
          return forms.at(-1)?.querySelector(`[data-testid="${id}"]`) !== null;
        },
        formTestId,
        testid,
      ),
    { timeout: 10_000, timeoutMsg: `No visible ${formTestId} has a ${testid} field` },
  );
  await browser.execute(
    (form, id, wanted) => {
      const forms = [...document.querySelectorAll<HTMLElement>(`[data-testid="${form}"]`)].filter(
        (item) => item.getClientRects().length > 0,
      );
      const scope: ParentNode = forms.at(-1) ?? document;
      const input = scope.querySelector<HTMLElement>(`[data-testid="${id}"]`) as HTMLInputElement | null;
      if (!input) throw new Error(`No field called ${id}`);
      input.value = wanted;
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    },
    formTestId,
    testid,
    value,
  );
  await browser.waitUntil(
    () =>
      browser.execute(
        (form, id, wanted) => {
          const forms = [...document.querySelectorAll<HTMLElement>(`[data-testid="${form}"]`)].filter(
            (item) => item.getClientRects().length > 0,
          );
          const input = forms.at(-1)?.querySelector<HTMLInputElement>(`[data-testid="${id}"]`);
          return input?.value === wanted;
        },
        formTestId,
        testid,
        value,
      ),
    { timeout: 5_000, timeoutMsg: `The ${testid} field did not take ${value}` },
  );
}

// Converts the browser's rgb()/rgba() string to a lower-case hex.
export function toHex(colour: string): string {
  const [red, green, blue] = colour.match(/\d+/g)!.slice(0, 3).map(Number);
  return `#${[red, green, blue].map((value) => value.toString(16).padStart(2, '0')).join('')}`;
}
