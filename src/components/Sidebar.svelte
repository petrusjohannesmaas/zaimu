<script lang="ts">
  import { Info, LayoutDashboard, Moon, ReceiptText, Settings, Star, Sun } from '@lucide/svelte';
  import { wishesStore } from '$lib/wishes.svelte';
  import { settings } from '$lib/settings.svelte';
  import type { Page } from '$lib/pages';
  import AboutDialog from './AboutDialog.svelte';

  let { page, onnavigate }: { page: Page; onnavigate: (page: Page) => void } = $props();

  const items = [
    { id: 'overview', name: 'Overview', icon: LayoutDashboard },
    { id: 'entries', name: 'Entries', icon: ReceiptText },
    { id: 'wishlist', name: 'Wishlist', icon: Star },
    { id: 'settings', name: 'Settings', icon: Settings },
  ] as const;

  const button =
    'flex h-12 w-12 items-center justify-center rounded-2xl text-white/80 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-white';

  let aboutOpen = $state(false);

  function toggleTheme() {
    void settings.setTheme(settings.resolvedTheme === 'dark' ? 'light' : 'dark');
  }
</script>

<!-- The content panel overlaps the sidebar by 24px (-ml-6 in App.svelte). The
     extra width and right padding keep the logo and icons 24px from both the
     window edge and the panel. -->
<aside class="z-0 flex w-30 shrink-0 flex-col items-center bg-[var(--accent-bg)] py-4 pr-6" aria-label="Main">
  <img src="/app-icon.png" alt="Zaimu" class="h-12 w-12 shrink-0 rounded-2xl shadow-sm" />

  <!-- Fills the space between the logo and the footer, so the four pages stay
       centred between them. -->
  <nav class="flex flex-1 flex-col justify-center gap-3" aria-label="Pages">
    {#each items as item}
      <button
        type="button"
        aria-label={item.name}
        aria-current={page === item.id ? 'page' : undefined}
        onclick={() => onnavigate(item.id)}
        class="{button} {page === item.id ? 'bg-white/20 text-white' : ''}"
      >
        <span class="relative">
          <item.icon size={22} strokeWidth={1.8} />
          {#if item.id === 'wishlist' && wishesStore.hasReady}
            <span
              class="absolute -top-1 -right-1 size-2.5 rounded-full bg-white ring-2 ring-[var(--accent-bg)]"
              data-testid="wishlist-dot"
              aria-hidden="true"
            ></span>
          {/if}
        </span>
      </button>
    {/each}
  </nav>

  <div class="flex flex-col gap-3" data-testid="sidebar-footer">
    <button
      type="button"
      aria-label="About Zaimu"
      title="About Zaimu"
      data-testid="sidebar-about"
      onclick={() => (aboutOpen = true)}
      class={button}
    >
      <Info size={22} strokeWidth={1.8} />
    </button>

    <button
      type="button"
      aria-label={settings.resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      title={settings.resolvedTheme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
      data-testid="sidebar-theme"
      onclick={toggleTheme}
      class={button}
    >
      {#if settings.resolvedTheme === 'dark'}
        <Sun size={22} strokeWidth={1.8} />
      {:else}
        <Moon size={22} strokeWidth={1.8} />
      {/if}
    </button>
  </div>
</aside>

<AboutDialog bind:open={aboutOpen} />
