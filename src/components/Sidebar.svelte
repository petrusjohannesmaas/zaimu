<script lang="ts">
  import { LayoutDashboard, ReceiptText, Settings, Star } from '@lucide/svelte';
  import { wishesStore } from '$lib/wishes.svelte';
  import type { Page } from '$lib/pages';

  let { page, onnavigate }: { page: Page; onnavigate: (page: Page) => void } = $props();

  const items = [
    { id: 'overview', name: 'Overview', icon: LayoutDashboard },
    { id: 'entries', name: 'Entries', icon: ReceiptText },
    { id: 'wishlist', name: 'Wishlist', icon: Star },
    { id: 'settings', name: 'Settings', icon: Settings },
  ] as const;
</script>

<aside class="z-0 flex w-24 shrink-0 flex-col items-center bg-[var(--accent-bg)] py-4" aria-label="Main">
  <img src="/app-icon.png" alt="Zaimu" class="h-12 w-12 rounded-2xl shadow-sm" />
  <nav class="mt-10 flex flex-col gap-3">
    {#each items as item}
      <button
        type="button"
        aria-label={item.name}
        aria-current={page === item.id ? 'page' : undefined}
        onclick={() => onnavigate(item.id)}
        class="flex h-12 w-12 items-center justify-center rounded-2xl text-white/80 transition-colors hover:bg-white/15 hover:text-white focus-visible:outline-white {page ===
        item.id
          ? 'bg-white/20 text-white'
          : ''}"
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
</aside>
