<script lang="ts">
  import { accents } from '$lib/accents';
  import { settings } from '$lib/settings.svelte';
  import { themes } from '../../themes';

  const button =
    'rounded-full px-4 py-1.5 text-sm transition-colors focus-visible:outline-[var(--ring)]';
</script>

<div class="max-w-2xl space-y-8">
  <div>
    <h2 class="text-lg font-medium">Theme</h2>
    <p class="mt-1 text-sm text-muted-foreground">Follow the system, or keep one theme.</p>
    <div class="mt-3 flex gap-2" role="group" aria-label="Theme">
      {#each themes as theme}
        <button
          type="button"
          aria-pressed={settings.theme === theme.id}
          onclick={() => settings.setTheme(theme.id)}
          class="{button} {settings.theme === theme.id
            ? 'bg-[var(--accent-bg)] text-[var(--primary-foreground)]'
            : 'bg-secondary text-secondary-foreground hover:bg-muted'}"
        >
          {theme.name}
        </button>
      {/each}
    </div>
  </div>

  <div>
    <h2 class="text-lg font-medium">Accent colour</h2>
    <p class="mt-1 text-sm text-muted-foreground">Colours the sidebar and the cards.</p>
    <div class="mt-3 flex flex-wrap gap-3" role="group" aria-label="Accent colour">
      {#each accents as accent}
        <button
          type="button"
          aria-label={accent.name}
          aria-pressed={settings.accent === accent.id}
          onclick={() => settings.setAccent(accent.id)}
          class="h-9 w-9 rounded-full ring-offset-2 ring-offset-background transition-shadow focus-visible:outline-[var(--ring)] {settings.accent ===
          accent.id
            ? 'ring-2 ring-foreground'
            : 'hover:ring-2 hover:ring-muted-foreground'}"
          style="background-color: {accent.hex}"
        ></button>
      {/each}
    </div>
  </div>

  {#if settings.saveError}
    <p class="text-sm text-destructive" role="alert" data-testid="appearance-error">
      {settings.saveError}
    </p>
  {/if}
</div>
