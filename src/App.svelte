<script lang="ts">
  import { House, PiggyBank, ReceiptText, Star } from '@lucide/svelte';
  import EntryForm from './components/EntryForm.svelte';
  import WishCelebration from './components/WishCelebration.svelte';
  import Entries from './pages/entries/Entries.svelte';
  import Overview from './pages/overview/Overview.svelte';
  import Savings from './pages/settings/Savings.svelte';
  import SettingsPage from './pages/settings/SettingsPage.svelte';
  import Wishlist from './pages/wishlist/Wishlist.svelte';
  import { appInfo } from '$lib/app-info';
  import { AppShell, type NavItem } from '$lib/components/shell';
  import { entriesStore } from '$lib/entries.svelte';
  import { settings } from '$lib/settings.svelte';
  import type { Page, SettingsSection } from '$lib/pages';
  import { wishesStore } from '$lib/wishes.svelte';

  let page = $state<Page>('overview');
  let visit = $state(0);
  let entryFormOpen = $state(false);
  let settingsSection = $state<SettingsSection>('appearance');

  const home: NavItem = { id: 'overview', label: 'Home', icon: House };
  // The Wishlist icon carries a dot while any active wish is ready to buy.
  const features = $derived<[NavItem, NavItem, NavItem]>([
    { id: 'entries', label: 'Entries', icon: ReceiptText },
    { id: 'wishlist', label: 'Wishlist', icon: Star, dot: wishesStore.hasReady },
    { id: 'savings', label: 'Savings', icon: PiggyBank },
  ]);

  // Every click in the sidebar counts as a visit, so opening the page that is
  // already showing reloads it rather than leaving old data on screen.
  function navigate(next: Page) {
    if (next === 'settings') settingsSection = 'appearance';
    page = next;
    visit += 1;
  }

  // The profile menu on Home opens Settings straight on Profile.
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

<AppShell
  logo={appInfo.logo}
  appName={appInfo.name}
  {home}
  {features}
  current={page}
  onnavigate={(id) => navigate(id as Page)}
>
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
  {:else if page === 'savings'}
    <section class="p-8" data-testid="savings-page">
      <h1 class="text-2xl font-semibold">Savings</h1>
      <div class="mt-8"><Savings /></div>
    </section>
  {:else}
    {#key visit}
      <SettingsPage section={settingsSection} />
    {/key}
  {/if}
</AppShell>

{#if entryFormOpen}
  <EntryForm bind:open={entryFormOpen} />
{/if}

{#if wishesStore.celebrating.length > 0}
  {@const wish = wishesStore.celebrating[0]}
  <WishCelebration {wish} onclose={() => wishesStore.dismiss(wish.id)} />
{/if}
