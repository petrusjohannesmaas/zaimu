<script lang="ts">
  import * as Dialog from '$lib/components/ui/dialog';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { api, type Category, type CategoryInput, type CategoryKind, type Envelope } from '$lib/api';
  import { categoriesStore } from '$lib/categories.svelte';
  import { ENVELOPES } from '$lib/entries';
  import Icon from './Icon.svelte';
  import IconPicker from './IconPicker.svelte';

  let {
    open = $bindable(false),
    category = null,
  }: { open?: boolean; category?: Category | null } = $props();

  let name = $state(category?.name ?? '');
  let kind = $state<CategoryKind>(category?.kind ?? 'spending');
  let envelope = $state<Envelope | null>(category?.defaultEnvelope ?? 'need');
  let icon = $state(category?.icon ?? 'shopping-cart');
  let pickerOpen = $state(false);
  let error = $state('');
  let saving = $state(false);

  function messageOf(value: unknown): string {
    if (value && typeof value === 'object' && 'message' in value) return String(value.message);
    return String(value);
  }

  function chooseKind(next: CategoryKind) {
    kind = next;
    envelope = next === 'spending' ? (envelope ?? 'need') : null;
  }

  async function save() {
    if (name.trim() === '') {
      error = 'Give the category a name';
      return;
    }
    const input: CategoryInput = {
      name: name.trim(),
      kind,
      defaultEnvelope: kind === 'spending' ? envelope : null,
      icon,
    };
    saving = true;
    error = '';
    try {
      if (category) await api.updateCategory(category.id, input);
      else await api.addCategory(input);
      categoriesStore.changed();
      open = false;
    } catch (value) {
      error = messageOf(value);
    } finally {
      saving = false;
    }
  }

  function onSubmit(event: SubmitEvent) {
    event.preventDefault();
    void save();
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="sm:max-w-md" data-testid="category-form">
    <Dialog.Header>
      <Dialog.Title>{category ? 'Edit category' : 'Add category'}</Dialog.Title>
      <Dialog.Description>Give it a name, a kind and an icon.</Dialog.Description>
    </Dialog.Header>

    <form class="space-y-4" onsubmit={onSubmit}>
      <div class="space-y-1.5">
        <Label for="category-name">Name</Label>
        <Input id="category-name" data-testid="category-name" bind:value={name} autocomplete="off" />
      </div>

      <div class="space-y-1.5">
        <Label>Kind</Label>
        <div class="flex gap-2" role="group" aria-label="Kind">
          <Button
            type="button"
            variant={kind === 'spending' ? 'default' : 'outline'}
            aria-pressed={kind === 'spending'}
            data-testid="category-kind-spending"
            disabled={category !== null}
            onclick={() => chooseKind('spending')}
          >
            Spending
          </Button>
          <Button
            type="button"
            variant={kind === 'income' ? 'default' : 'outline'}
            aria-pressed={kind === 'income'}
            data-testid="category-kind-income"
            disabled={category !== null}
            onclick={() => chooseKind('income')}
          >
            Income
          </Button>
        </div>
      </div>

      {#if kind === 'spending'}
        <div class="space-y-1.5">
          <Label for="category-envelope">Default envelope</Label>
          <select
            id="category-envelope"
            data-testid="category-envelope"
            class="border-input bg-transparent h-8 w-full min-w-0 rounded-lg border px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            bind:value={envelope}
          >
            {#each ENVELOPES as item (item.id)}
              <option value={item.id}>{item.name}</option>
            {/each}
          </select>
        </div>
      {/if}

      <div class="space-y-1.5">
        <Label>Icon</Label>
        <button
          type="button"
          class="flex h-9 w-full items-center gap-3 rounded-lg border border-input px-2.5 text-left text-sm hover:bg-muted focus-visible:outline-ring"
          data-testid="category-icon"
          onclick={() => (pickerOpen = true)}
        >
          <Icon name={icon} size={18} />
          <span>{icon}</span>
        </button>
      </div>

      {#if error}
        <p class="text-sm text-destructive" role="alert" data-testid="category-error">{error}</p>
      {/if}

      <Dialog.Footer>
        <Button type="button" variant="outline" data-testid="category-cancel" onclick={() => (open = false)}>Cancel</Button>
        <Button type="submit" data-testid="category-save" disabled={saving}>Save</Button>
      </Dialog.Footer>
    </form>
  </Dialog.Content>
</Dialog.Root>

<IconPicker bind:open={pickerOpen} value={icon} onpick={(name) => (icon = name)} />
