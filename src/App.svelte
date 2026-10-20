<script lang="ts">
  import EntryForm from './components/EntryForm.svelte';
  import Sidebar from './components/Sidebar.svelte';
  import WishCelebration from './components/WishCelebration.svelte';
  import Entries from './pages/entries/Entries.svelte';
  import Overview from './pages/overview/Overview.svelte';
  import SettingsPage from './pages/settings/SettingsPage.svelte';
  import Wishlist from './pages/wishlist/Wishlist.svelte';
  import { entriesStore } from '$lib/entries.svelte';
  import { settings } from '$lib/settings.svelte';
  import type { Page, SettingsSection } from '$lib/pages';
  import { wishesStore } from '$lib/wishes.svelte';

  let page = $state<Page>('overview');
  let visit = $state(0);
  let entryFormOpen = $state(false);
  let settingsSection = $state<SettingsSection>('appearance');

  // Every click in the sidebar counts as a visit, so opening the page that is
  // already showing reloads it rather than leaving old data on screen.
  function navigate(next: Page) {
    if (next === 'settings') settingsSection = 'appearance';
    page = next;
    visit += 1;
  }

  // The overview's "Add your name" opens Settings straight on Profile.
  function openSettings(section: SettingsSection) {
    settingsSection = section;
    page = 'settings';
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
      {#if settings.loadError}
        <p class="m-4 text-sm text-destructive" role="alert" data-testid="settings-load-error">
          {settings.loadError}
        </p>
      {/if}
      {#if page === 'overview'}
        <Overview visit={visit} onnavigate={navigate} onopensettings={openSettings} />
      {:else if page === 'entries'}
        <Entries />
      {:else if page === 'wishlist'}
        <Wishlist />
      {:else}
        <SettingsPage section={settingsSection} />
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
