<script lang="ts">
  import { untrack } from 'svelte';
  import * as Dialog from '$lib/components/ui/dialog';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { SHORTLIST, isKnownIcon } from '$lib/icons';
  import Icon from './Icon.svelte';

  let {
    open = $bindable(false),
    value = 'shopping-cart',
    onpick,
  }: { open?: boolean; value?: string; onpick: (name: string) => void } = $props();

  let query = $state(untrack(() => value));

  $effect(() => {
    if (open) query = value;
  });

  const found = $derived(isKnownIcon(query.trim()));
  const matches = $derived(SHORTLIST.filter((name) => name.includes(query.trim().toLowerCase())));

  function pick(name: string) {
    query = name;
  }

  function save() {
    if (!found) return;
    onpick(query.trim());
    open = false;
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="sm:max-w-lg" data-testid="icon-picker">
    <Dialog.Header>
      <Dialog.Title>Pick an icon</Dialog.Title>
      <Dialog.Description>Pick one below, or type any Lucide name.</Dialog.Description>
    </Dialog.Header>

    <div class="space-y-3">
      <Input
        data-testid="icon-search"
        aria-label="Lucide icon name"
        placeholder="ice-cream-cone"
        autocomplete="off"
        bind:value={query}
      />

      {#if query.trim()}
        {#if found}
          <div class="flex items-center gap-3 rounded-lg border border-border p-3" data-testid="icon-preview">
            <Icon name={query.trim()} size={32} />
            <span class="text-sm">{query.trim()}</span>
          </div>
        {:else}
          <p class="text-sm text-destructive" data-testid="icon-unknown">
            No Lucide icon called {query.trim()}
          </p>
        {/if}
      {/if}

      <div class="grid max-h-64 grid-cols-8 gap-2 overflow-y-auto">
        {#each matches as name (name)}
          <button
            type="button"
            class="flex h-9 items-center justify-center rounded-lg hover:bg-muted focus-visible:outline-ring"
            aria-label={name}
            aria-pressed={query.trim() === name}
            onclick={() => pick(name)}
          >
            <Icon name={name} size={20} />
          </button>
        {/each}
      </div>
    </div>

    <Dialog.Footer>
      <Button variant="outline" data-testid="icon-cancel" onclick={() => (open = false)}>Cancel</Button>
      <Button data-testid="icon-save" disabled={!found} onclick={save}>Use icon</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
