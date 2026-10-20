<script lang="ts">
  import Appearance from './Appearance.svelte';
  import Categories from './Categories.svelte';
  import Savings from './Savings.svelte';

  const sections = [
    { id: 'appearance', name: 'Appearance' },
    { id: 'categories', name: 'Categories' },
    { id: 'savings', name: 'Savings' },
  ] as const;
  let section = $state<(typeof sections)[number]['id']>('appearance');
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
    {/if}
  </div>
</section>
