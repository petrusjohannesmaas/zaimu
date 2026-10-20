<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import * as Dialog from '$lib/components/ui/dialog';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { Textarea } from '$lib/components/ui/textarea';
  import { api, type Category, type Entry, type EntryInput, type EntryKind, type Envelope } from '$lib/api';
  import { today } from '$lib/dates';
  import { entriesStore } from '$lib/entries.svelte';
  import {
    ENVELOPES,
    MAX_AMOUNT_CENTS,
    MAX_NOTE_LENGTH,
    categoriesFor,
    defaultEnvelope,
  } from '$lib/entries';
  import { parseMoney } from '$lib/money';
  import { settings } from '$lib/settings.svelte';
  import ConfirmDialog from './ConfirmDialog.svelte';

  let {
    open = $bindable(false),
    entry = null,
    presetCategoryId = null,
  }: { open?: boolean; entry?: Entry | null; presetCategoryId?: number | null } = $props();

  // A fresh form is mounted for each open, so its fields start from the entry
  // and no later render writes them again.
  const source = untrack(() => entry);
  let categories = $state<Category[]>([]);
  let kind = $state<EntryKind>(source?.kind ?? 'spent');
  let date = $state(source?.date ?? today());
  let amountText = $state(source ? (source.amountCents / 100).toFixed(2) : '');
  let categoryId = $state<number | null>(null);
  let envelope = $state<Envelope | null>(source?.envelope ?? null);
  let note = $state(source?.note ?? '');
  let error = $state('');
  let saving = $state(false);
  // True once the entry is stored but the last-used category was not saved.
  let stored = $state(false);
  let confirming = $state(false);
  let ready = $state(false);
  let amountInput = $state<HTMLInputElement | null>(null);

  // The options for the current kind, plus the entry's own category when it is
  // archived and no longer offered.
  const options = $derived.by(() => {
    const offered = categoriesFor(categories, kind);
    const own = source && source.kind === kind ? categories.find((item) => item.id === source.categoryId) : undefined;
    if (own && !offered.some((item) => item.id === own.id)) return [own, ...offered];
    return offered;
  });

  function messageOf(value: unknown): string {
    if (value && typeof value === 'object' && 'message' in value) return String(value.message);
    return String(value);
  }

  function pickCategory(forKind: EntryKind, wanted: number | null): Category | undefined {
    const offered = categoriesFor(categories, forKind);
    return offered.find((item) => item.id === wanted) ?? offered[0];
  }

  onMount(async () => {
    categories = await api.listCategories();
    if (!open) return;
    const category = pickCategory(kind, source ? source.categoryId : (presetCategoryId ?? settings.lastCategoryId));
    categoryId = category?.id ?? null;
    envelope = source ? source.envelope : defaultEnvelope(category);
    ready = true;
    await tick();
    amountInput?.focus();
  });

  function chooseKind(next: EntryKind) {
    kind = next;
    const category = pickCategory(next, categoryId);
    categoryId = category?.id ?? null;
    envelope = next === 'spent' ? defaultEnvelope(category) : null;
  }

  function chooseCategory(event: Event) {
    const id = Number((event.currentTarget as HTMLSelectElement).value);
    categoryId = id;
    const category = categories.find((item) => item.id === id);
    if (kind === 'spent') envelope = defaultEnvelope(category);
  }

  function amountTextNow(): string {
    // The field is the source of truth for the amount.
    return amountInput?.value ?? '';
  }

  function localError(): string {
    const text = amountTextNow();
    if (text.trim() === '' || parseMoney(text) === null) return 'Enter an amount, such as 12.50';
    const cents = parseMoney(text)!;
    if (cents <= 0) return 'Enter an amount above R0.00';
    if (cents > MAX_AMOUNT_CENTS) return 'The amount cannot be above R10,000,000.00';
    if (date > today()) return 'The date cannot be after today';
    if (note.length > MAX_NOTE_LENGTH) return `The note cannot be longer than ${MAX_NOTE_LENGTH} characters`;
    if (!categoryId) return 'Pick a category';
    if (kind === 'spent' && !envelope) return 'Pick an envelope';
    return '';
  }

  async function save() {
    if (stored) {
      open = false;
      return;
    }
    const problem = localError();
    if (problem) {
      error = problem;
      return;
    }
    const input: EntryInput = {
      date,
      kind,
      envelope: kind === 'spent' ? envelope : null,
      categoryId: categoryId!,
      amountCents: parseMoney(amountTextNow())!,
      note,
    };
    saving = true;
    error = '';
    try {
      if (source) await api.updateEntry(source.id, input);
      else await api.addEntry(input);
    } catch (value) {
      error = messageOf(value);
      saving = false;
      return;
    }
    entriesStore.changed();
    try {
      await settings.setLastCategoryId(input.categoryId);
      open = false;
    } catch (value) {
      stored = true;
      error = `The entry was saved, but the last-used category could not be remembered. ${messageOf(value)} Press Close to close.`;
    } finally {
      saving = false;
    }
  }

  async function remove() {
    if (!source) return;
    try {
      await api.deleteEntry(source.id);
      entriesStore.changed();
      open = false;
    } catch (value) {
      error = messageOf(value);
      confirming = false;
    }
  }

  function onSubmit(event: SubmitEvent) {
    event.preventDefault();
    void save();
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="sm:max-w-md" data-testid="entry-form">
    <Dialog.Header>
      <Dialog.Title>{source ? 'Edit entry' : 'Add entry'}</Dialog.Title>
      <Dialog.Description>
        {source ? 'Change the details and save.' : 'Record what you spent or received.'}
      </Dialog.Description>
    </Dialog.Header>

    <form class="space-y-4" onsubmit={onSubmit}>
      {#if ready}
      <div class="flex gap-2" role="group" aria-label="Kind">
        <Button
          type="button"
          variant={kind === 'spent' ? 'default' : 'outline'}
          aria-pressed={kind === 'spent'}
          data-testid="entry-kind-spent"
          disabled={stored}
          onclick={() => chooseKind('spent')}
        >
          Spent
        </Button>
        <Button
          type="button"
          variant={kind === 'received' ? 'default' : 'outline'}
          aria-pressed={kind === 'received'}
          data-testid="entry-kind-received"
          disabled={stored}
          onclick={() => chooseKind('received')}
        >
          Received
        </Button>
      </div>

      <div class="space-y-1.5">
        <Label for="entry-amount">Amount</Label>
        <Input
          id="entry-amount"
          data-testid="entry-amount"
          bind:ref={amountInput}
          bind:value={amountText}
          inputmode="decimal"
          placeholder="R0.00"
          autocomplete="off"
          disabled={stored}
        />
      </div>

      <div class="grid grid-cols-2 gap-3">
        <div class="space-y-1.5">
          <Label for="entry-date">Date</Label>
          <Input id="entry-date" data-testid="entry-date" type="date" bind:value={date} disabled={stored} />
        </div>
        <div class="space-y-1.5">
          <Label for="entry-category">Category</Label>
          <select
            id="entry-category"
            data-testid="entry-category"
            class="border-input bg-transparent h-8 w-full min-w-0 rounded-lg border px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            bind:value={categoryId}
            onchange={chooseCategory}
            disabled={stored}
          >
            {#each options as category (category.id)}
              <option value={category.id}>{category.name}</option>
            {/each}
          </select>
        </div>
      </div>

      {#if kind === 'spent'}
        <div class="space-y-1.5">
          <Label for="entry-envelope">Envelope</Label>
          <select
            id="entry-envelope"
            data-testid="entry-envelope"
            class="border-input bg-transparent h-8 w-full min-w-0 rounded-lg border px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            bind:value={envelope}
            disabled={stored}
          >
            {#each ENVELOPES as item (item.id)}
              <option value={item.id}>{item.name}</option>
            {/each}
          </select>
        </div>
      {/if}

      <div class="space-y-1.5">
        <div class="flex items-center justify-between">
          <Label for="entry-note">Note</Label>
          <span class="text-xs text-muted-foreground" data-testid="entry-note-counter">{note.length}/{MAX_NOTE_LENGTH}</span>
        </div>
        <Textarea id="entry-note" data-testid="entry-note" bind:value={note} maxlength={MAX_NOTE_LENGTH} rows={3} disabled={stored} />
      </div>

      {#if error}
        <p class="text-sm text-destructive" role="alert" data-testid="entry-error">{error}</p>
      {/if}

      <Dialog.Footer>
        {#if source}
          <Button
            type="button"
            variant="destructive"
            class="sm:mr-auto"
            data-testid="entry-delete"
            disabled={stored}
            onclick={() => (confirming = true)}
          >
            Delete
          </Button>
        {/if}
        <Button type="button" variant="outline" data-testid="entry-cancel" disabled={stored} onclick={() => (open = false)}>Cancel</Button>
        <Button type="submit" data-testid="entry-save" disabled={saving}>{stored ? 'Close' : 'Save'}</Button>
      </Dialog.Footer>
      {:else}
        <p class="py-6 text-center text-sm text-muted-foreground">Loading…</p>
      {/if}
    </form>
  </Dialog.Content>
</Dialog.Root>

<ConfirmDialog
  bind:open={confirming}
  title="Delete this entry?"
  message="It will be removed from the Entries page. This cannot be undone."
  confirmLabel="Delete"
  onconfirm={remove}
/>
