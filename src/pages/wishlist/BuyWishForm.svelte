<script lang="ts">
  import { onMount, tick, untrack } from 'svelte';
  import * as Dialog from '$lib/components/ui/dialog';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { Textarea } from '$lib/components/ui/textarea';
  import {
    api,
    type BuyInput,
    type BuyResult,
    type Category,
    type Envelope,
    type Wish,
  } from '$lib/api';
  import { today } from '$lib/dates';
  import { SPENDING_ENVELOPES, MAX_AMOUNT_CENTS, MAX_NOTE_LENGTH, categoriesFor } from '$lib/entries';
  import { formatMoney, parseMoney } from '$lib/money';

  let {
    open = $bindable(false),
    wish,
    onsaved,
  }: { open?: boolean; wish: Wish; onsaved: (result: BuyResult) => void | Promise<void> } = $props();

  const source = untrack(() => wish);
  let amountText = $state((source.priceCents / 100).toFixed(2));
  let date = $state(today());
  let envelope = $state<Envelope>('want');
  let categoryId = $state<number | null>(null);
  let note = $state(source.title);
  let categories = $state<Category[]>([]);
  let error = $state('');
  let saving = $state(false);
  let ready = $state(false);

  const amountCents = $derived(parseMoney(amountText) ?? 0);
  const fromFund = $derived(Math.min(Math.max(amountCents, 0), source.allocatedCents));
  const extra = $derived(Math.max(0, amountCents - source.allocatedCents));

  const options = $derived(categoriesFor(categories, 'spent'));

  function messageOf(value: unknown): string {
    if (value && typeof value === 'object' && 'message' in value) return String(value.message);
    return String(value);
  }

  onMount(async () => {
    try {
      categories = await api.listCategories();
      const shopping = categoriesFor(categories, 'spent').find((category) => category.name === 'Shopping');
      const fallback = categoriesFor(categories, 'spent')[0];
      categoryId = shopping?.id ?? fallback?.id ?? null;
      ready = true;
      await tick();
    } catch (value) {
      error = messageOf(value);
    }
  });

  function localError(): string {
    if (amountText.trim() === '' || parseMoney(amountText) === null) return 'Enter an amount, such as 12.50';
    const cents = parseMoney(amountText)!;
    if (cents <= 0) return 'Enter an amount above R0.00';
    if (cents > MAX_AMOUNT_CENTS) return 'The amount cannot be above R10,000,000.00';
    if (date > today()) return 'The date cannot be after today';
    if (note.length > MAX_NOTE_LENGTH) return `The note cannot be longer than ${MAX_NOTE_LENGTH} characters`;
    if (!categoryId) return 'Pick a category';
    return '';
  }

  async function save() {
    const problem = localError();
    if (problem) {
      error = problem;
      return;
    }
    const input: BuyInput = {
      date,
      envelope,
      categoryId: categoryId!,
      amountCents: parseMoney(amountText)!,
      note,
    };
    saving = true;
    error = '';
    try {
      const result = await api.buyWish(source.id, input);
      await onsaved(result);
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
  <Dialog.Content class="sm:max-w-md" data-testid="buy-form">
    <Dialog.Header>
      <Dialog.Title>Bought {source.title}</Dialog.Title>
      <Dialog.Description>
        {formatMoney(source.priceCents)} · {formatMoney(source.allocatedCents)} is in the wish fund for it.
      </Dialog.Description>
    </Dialog.Header>

    <form class="space-y-4" onsubmit={onSubmit}>
      {#if ready}
        <div class="space-y-1.5">
          <Label for="buy-amount">Amount</Label>
          <Input id="buy-amount" data-testid="buy-amount" bind:value={amountText} inputmode="decimal" autocomplete="off" />
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div class="space-y-1.5">
            <Label for="buy-date">Date</Label>
            <Input id="buy-date" data-testid="buy-date" type="date" bind:value={date} />
          </div>
          <div class="space-y-1.5">
            <Label for="buy-envelope">Envelope</Label>
            <select
              id="buy-envelope"
              data-testid="buy-envelope"
              class="border-input bg-transparent h-8 w-full min-w-0 rounded-lg border px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              bind:value={envelope}
            >
              {#each SPENDING_ENVELOPES as item (item.id)}
                <option value={item.id}>{item.name}</option>
              {/each}
            </select>
          </div>
        </div>

        <div class="space-y-1.5">
          <Label for="buy-category">Category</Label>
          <select
            id="buy-category"
            data-testid="buy-category"
            class="border-input bg-transparent h-8 w-full min-w-0 rounded-lg border px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            bind:value={categoryId}
          >
            {#each options as category (category.id)}
              <option value={category.id}>{category.name}</option>
            {/each}
          </select>
        </div>

        <div class="rounded-xl bg-muted px-4 py-3 text-sm">
          <p data-testid="buy-from-fund">The wish fund pays {formatMoney(fromFund)}</p>
          {#if extra > 0}
            <p class="mt-1 text-muted-foreground" data-testid="buy-extra">
              {formatMoney(extra)} of this comes from this month's money
            </p>
          {/if}
        </div>

        <div class="space-y-1.5">
          <div class="flex items-center justify-between">
            <Label for="buy-note">Note</Label>
            <span class="text-xs text-muted-foreground" data-testid="buy-note-counter">{note.length}/{MAX_NOTE_LENGTH}</span>
          </div>
          <Textarea id="buy-note" data-testid="buy-note" bind:value={note} maxlength={MAX_NOTE_LENGTH} rows={3} />
        </div>

        {#if error}
          <p class="text-sm text-destructive" role="alert" data-testid="buy-error">{error}</p>
        {/if}

        <Dialog.Footer>
          <Button type="button" variant="outline" data-testid="buy-cancel" onclick={() => (open = false)}>Cancel</Button>
          <Button type="submit" data-testid="buy-save" disabled={saving}>Save</Button>
        </Dialog.Footer>
      {:else}
        <p class="py-6 text-center text-sm text-muted-foreground">Loading…</p>
      {/if}
    </form>
  </Dialog.Content>
</Dialog.Root>
