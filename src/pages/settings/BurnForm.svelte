<script lang="ts">
  import { onMount } from 'svelte';
  import * as Dialog from '$lib/components/ui/dialog';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { Textarea } from '$lib/components/ui/textarea';
  import { api, type BurnInput, type BurnResult, type Category, type Envelope, type Pots } from '$lib/api';
  import { today } from '$lib/dates';
  import { SPENDING_ENVELOPES, MAX_AMOUNT_CENTS, MAX_NOTE_LENGTH, categoriesFor, defaultEnvelope } from '$lib/entries';
  import { formatMoney, parseMoney } from '$lib/money';
  import { settings } from '$lib/settings.svelte';

  let {
    open = $bindable(false),
    pots,
    onsaved,
  }: { open?: boolean; pots: Pots; onsaved: (result: BurnResult) => void } = $props();

  let categories = $state<Category[]>([]);
  let categoryId = $state<number | null>(null);
  let envelope = $state<Envelope | null>(null);
  let amountText = $state('');
  let date = $state(today());
  let note = $state('');
  let error = $state('');
  let saving = $state(false);
  // True once the burn is stored but the last-used category was not saved.
  let stored = $state(false);
  // The parent removes this form when it hears about the burn, so it hears only as the form closes.
  let storedResult: BurnResult | null = null;
  let ready = $state(false);

  const options = $derived(categoriesFor(categories, 'spent'));
  const amount = $derived(parseMoney(amountText) ?? 0);
  const fromGeneral = $derived(Math.min(Math.max(amount, 0), Math.max(pots.generalCents, 0)));
  const fromWish = $derived(Math.max(0, amount - fromGeneral));
  const total = $derived(pots.generalCents + pots.wishFundCents);

  // A burn counts as spending, so a category that defaults to Saving falls back to Surprise.
  function burnEnvelope(category: Category | undefined): Envelope | null {
    const preferred = defaultEnvelope(category);
    return preferred === 'saving' ? 'surprise' : preferred;
  }

  onMount(async () => {
    categories = await api.listCategories();
    if (!open) return;
    const offered = categoriesFor(categories, 'spent');
    const category = offered.find((item) => item.id === settings.lastCategoryId) ?? offered[0];
    categoryId = category?.id ?? null;
    envelope = burnEnvelope(category);
    ready = true;
  });

  function chooseCategory(event: Event) {
    const id = Number((event.currentTarget as HTMLSelectElement).value);
    categoryId = id;
    envelope = burnEnvelope(categories.find((item) => item.id === id));
  }

  function validate(): string {
    if (amountText.trim() === '' || parseMoney(amountText) === null) return 'Enter an amount, such as 12.50';
    if (amount <= 0) return 'Enter an amount above R0.00';
    if (amount > MAX_AMOUNT_CENTS) return 'The amount cannot be above R10,000,000.00';
    if (amount > total) return `The burn is more than both savings pots together (${formatMoney(total)})`;
    if (date > today()) return 'The date cannot be after today';
    if (note.length > MAX_NOTE_LENGTH) return `The note cannot be longer than ${MAX_NOTE_LENGTH} characters`;
    if (!categoryId) return 'Pick a category';
    if (!envelope) return 'Pick an envelope';
    return '';
  }

  function messageOf(value: unknown): string {
    if (value && typeof value === 'object' && 'message' in value) return String(value.message);
    return String(value);
  }

  function finish() {
    const result = storedResult;
    storedResult = null;
    if (result) onsaved(result);
  }

  async function save() {
    if (stored) {
      finish();
      open = false;
      return;
    }
    const problem = validate();
    if (problem) {
      error = problem;
      return;
    }
    const input: BurnInput = {
      date,
      envelope,
      categoryId: categoryId!,
      amountCents: amount,
      note,
    };
    saving = true;
    error = '';
    let result: BurnResult;
    try {
      result = await api.addBurn(input);
    } catch (value) {
      error = messageOf(value);
      saving = false;
      return;
    }
    storedResult = result;
    try {
      await settings.setLastCategoryId(input.categoryId);
      finish();
      open = false;
    } catch (value) {
      stored = true;
      error = `The burn was saved, but the last-used category could not be remembered. ${messageOf(value)} Press Close to close.`;
    } finally {
      saving = false;
    }
  }

  function onSubmit(event: SubmitEvent) {
    event.preventDefault();
    void save();
  }
</script>

<Dialog.Root bind:open onOpenChange={(value) => !value && finish()}>
  <Dialog.Content class="sm:max-w-md" data-testid="burn-form">
    <Dialog.Header>
      <Dialog.Title>Log what it paid for</Dialog.Title>
      <Dialog.Description>This is one entry, paid from your savings.</Dialog.Description>
    </Dialog.Header>

    <form class="space-y-4" onsubmit={onSubmit}>
      {#if ready}
        <div class="space-y-1.5">
          <Label for="burn-amount">Amount</Label>
          <Input
            id="burn-amount"
            data-testid="burn-amount"
            bind:value={amountText}
            inputmode="decimal"
            placeholder="R0.00"
            autocomplete="off"
            disabled={stored}
          />
        </div>

        <div class="grid grid-cols-2 gap-3">
          <div class="space-y-1.5">
            <Label for="burn-date">Date</Label>
            <Input id="burn-date" data-testid="burn-date" type="date" bind:value={date} disabled={stored} />
          </div>
          <div class="space-y-1.5">
            <Label for="burn-category">Category</Label>
            <select
              id="burn-category"
              data-testid="burn-category"
              class="border-input h-8 w-full min-w-0 rounded-lg border bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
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

        <div class="space-y-1.5">
          <Label for="burn-envelope">Envelope</Label>
          <select
            id="burn-envelope"
            data-testid="burn-envelope"
            class="border-input h-8 w-full min-w-0 rounded-lg border bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
            bind:value={envelope}
            disabled={stored}
          >
            {#each SPENDING_ENVELOPES as item (item.id)}
              <option value={item.id}>{item.name}</option>
            {/each}
          </select>
        </div>

        <div class="space-y-1.5">
          <div class="flex items-center justify-between">
            <Label for="burn-note">Note</Label>
            <span class="text-xs text-muted-foreground">{note.length}/{MAX_NOTE_LENGTH}</span>
          </div>
          <Textarea id="burn-note" data-testid="burn-note" bind:value={note} maxlength={MAX_NOTE_LENGTH} rows={3} disabled={stored} />
        </div>

        <p class="rounded-lg bg-muted px-3 py-2 text-sm text-muted-foreground" data-testid="burn-preview">
          From general savings {formatMoney(fromGeneral)} · from the wish fund {formatMoney(fromWish)}
        </p>

        {#if error}
          <p class="text-sm text-destructive" role="alert" data-testid="burn-error">{error}</p>
        {/if}

        <Dialog.Footer>
          <Button type="button" variant="outline" data-testid="burn-cancel" onclick={() => (open = false)} disabled={stored}>Cancel</Button>
          <Button type="submit" data-testid="burn-save" disabled={saving}>{stored ? 'Close' : 'Save the burn'}</Button>
        </Dialog.Footer>
      {:else}
        <p class="py-6 text-center text-sm text-muted-foreground">Loading…</p>
      {/if}
    </form>
  </Dialog.Content>
</Dialog.Root>
