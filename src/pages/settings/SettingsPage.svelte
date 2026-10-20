<script lang="ts">
  import { untrack } from 'svelte';
  import type { SettingsSection } from '$lib/pages';
  import Appearance from './Appearance.svelte';
  import Categories from './Categories.svelte';
  import Data from './Data.svelte';
  import Profile from './Profile.svelte';
  import Savings from './Savings.svelte';

  const sections: { id: SettingsSection; name: string }[] = [
    { id: 'appearance', name: 'Appearance' },
    { id: 'categories', name: 'Categories' },
    { id: 'savings', name: 'Savings' },
    { id: 'profile', name: 'Profile' },
    { id: 'data', name: 'Data' },
  ];
  let { section: initialSection = 'appearance' }: { section?: SettingsSection } = $props();
  let section = $state<SettingsSection>(untrack(() => initialSection));
</script>

<section class="p-8" data-testid="settings-page">
  <h1 class="text-2xl font-semibold">Settings</h1>
  <nav class="mt-6 flex gap-2 border-b border-border" aria-label="Settings sections">
    {#each sections as item}
      <button
        type="button"
        aria-current={section === item.id ? 'page' : undefined}
        onclick={() => (section = item.id)}
        class="-mb-px border-b-2 px-3 pb-2 text-sm transition-colors {section === item.id
          ? 'border-[var(--accent-bg)] font-medium'
          : 'border-transparent text-muted-foreground hover:text-foreground'}"
      >
        {item.name}
      </button>
    {/each}
  </nav>
  <div class="mt-8">
    {#if section === 'appearance'}
      <Appearance />
    {:else if section === 'categories'}
      <Categories />
    {:else if section === 'savings'}
      <Savings />
    {:else if section === 'profile'}
      <Profile />
    {:else if section === 'data'}
      <Data />
    {/if}
  </div>
</section>
