<script lang="ts">
  import EntryForm from './components/EntryForm.svelte';
  import Sidebar from './components/Sidebar.svelte';
  import WishCelebration from './components/WishCelebration.svelte';
  import Entries from './pages/entries/Entries.svelte';
  import Overview from './pages/overview/Overview.svelte';
  import SettingsPage from './pages/settings/SettingsPage.svelte';
  import Wishlist from './pages/wishlist/Wishlist.svelte';
  import { entriesStore } from '$lib/entries.svelte';
  import type { Page } from '$lib/pages';
  import { wishesStore } from '$lib/wishes.svelte';

  let page = $state<Page>('overview');
  let visit = $state(0);
  let entryFormOpen = $state(false);

  // Every click in the sidebar counts as a visit, so opening the page that is
  // already showing reloads it rather than leaving old data on screen.
  function navigate(next: Page) {
    page = next;
    visit += 1;
  }

  // Ctrl+N opens the entry form on any page.
  function onKeydown(event: KeyboardEvent) {
    if ((event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === 'n') {
      event.preventDefault();
      entryFormOpen = true;
    }
  }

  // A saving, a burn or a rebalance can complete a wish. The store works out
  // which ones are newly ready and the overlay names the first.
  $effect(() => {
    void entriesStore.version;
    void wishesStore.refresh();
  });
</script>

<svelte:window onkeydown={onKeydown} />

<div class="flex h-screen w-screen overflow-hidden bg-[var(--accent-bg)]" data-testid="app-shell">
  <Sidebar {page} onnavigate={navigate} />
  <main class="relative z-10 -ml-6 flex min-w-0 flex-1 py-3 pr-3">
    <div class="h-full w-full overflow-y-auto rounded-[28px] bg-background shadow-xl" data-testid="content-panel">
      {#if page === 'overview'}
        <Overview visit={visit} onnavigate={navigate} />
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

{#if entryFormOpen}
  <EntryForm bind:open={entryFormOpen} />
{/if}

{#if wishesStore.celebrating.length > 0}
  {@const wish = wishesStore.celebrating[0]}
  <WishCelebration {wish} onclose={() => wishesStore.dismiss(wish.id)} />
{/if}
