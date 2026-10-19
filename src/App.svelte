<script lang="ts">
  import Sidebar from './components/Sidebar.svelte';
  import Entries from './pages/entries/Entries.svelte';
  import Overview from './pages/overview/Overview.svelte';
  import SettingsPage from './pages/settings/SettingsPage.svelte';
  import Wishlist from './pages/wishlist/Wishlist.svelte';
  import type { Page } from '$lib/pages';

  let page = $state<Page>('overview');
</script>

<div class="flex h-screen w-screen overflow-hidden bg-[var(--accent-bg)]" data-testid="app-shell">
  <Sidebar {page} onnavigate={(next) => (page = next)} />
  <main class="relative z-10 -ml-6 flex min-w-0 flex-1 py-3 pr-3">
    <div class="h-full w-full overflow-y-auto rounded-[28px] bg-background shadow-xl" data-testid="content-panel">
      {#if page === 'overview'}
        <Overview />
      {:else if page === 'entries'}
        <Entries />
      {:else if page === 'wishlist'}
        <Wishlist />
      {:else}
        <SettingsPage />
      {/if}
    </div>
  </main>
</div>
