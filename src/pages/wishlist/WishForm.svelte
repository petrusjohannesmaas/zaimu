<script lang="ts">
  import { onMount, tick } from 'svelte';
  import * as Dialog from '$lib/components/ui/dialog';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { Textarea } from '$lib/components/ui/textarea';
  import { api, type Wish, type WishInput } from '$lib/api';
  import { MAX_AMOUNT_CENTS, MAX_NOTE_LENGTH } from '$lib/entries';
  import { parseMoney } from '$lib/money';

  let {
    open = $bindable(false),
    wish = null,
    onsaved,
  }: { open?: boolean; wish?: Wish | null; onsaved: () => void | Promise<void> } = $props();

  let title = $state(wish?.title ?? '');
  let priceText = $state(wish ? (wish.priceCents / 100).toFixed(2) : '');
  let url = $state(wish?.url ?? '');
  let note = $state(wish?.note ?? '');
  let error = $state('');
  let saving = $state(false);
  let titleInput = $state<HTMLInputElement | null>(null);

  onMount(async () => {
    await tick();
    titleInput?.focus();
  });

  function messageOf(value: unknown): string {
    if (value && typeof value === 'object' && 'message' in value) return String(value.message);
    return String(value);
  }

  function localError(): string {
    if (title.trim() === '') return 'Give the wish a title';
    if (priceText.trim() === '' || parseMoney(priceText) === null) return 'Enter a price, such as 1,200.00';
    const cents = parseMoney(priceText)!;
    if (cents <= 0) return 'The price must be above R0.00';
    if (cents > MAX_AMOUNT_CENTS) return 'The price cannot be above R10,000,000.00';
    if (note.length > MAX_NOTE_LENGTH) return `The note cannot be longer than ${MAX_NOTE_LENGTH} characters`;
    const link = url.trim();
    if (link !== '' && !link.startsWith('http://') && !link.startsWith('https://')) {
      return 'The link must start with http:// or https://';
    }
    return '';
  }

  async function save() {
    const problem = localError();
    if (problem) {
      error = problem;
      return;
    }
    const input: WishInput = {
      title: title.trim(),
      priceCents: parseMoney(priceText)!,
      url: url.trim(),
      note,
    };
    saving = true;
    error = '';
    try {
      if (wish) await api.updateWish(wish.id, input);
      else await api.addWish(input);
      await onsaved();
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
  <Dialog.Content class="sm:max-w-md" data-testid="wish-form">
    <Dialog.Header>
      <Dialog.Title>{wish ? 'Edit wish' : 'Add wish'}</Dialog.Title>
      <Dialog.Description>What are you saving for?</Dialog.Description>
    </Dialog.Header>

    <form class="space-y-4" onsubmit={onSubmit}>
      <div class="space-y-1.5">
        <Label for="wish-title">Title</Label>
        <Input id="wish-title" data-testid="wish-title" bind:value={title} bind:ref={titleInput} autocomplete="off" />
      </div>

      <div class="space-y-1.5">
        <Label for="wish-price">Price</Label>
        <Input
          id="wish-price"
          data-testid="wish-price"
          bind:value={priceText}
          inputmode="decimal"
          placeholder="R0.00"
          autocomplete="off"
        />
      </div>

      <div class="space-y-1.5">
        <Label for="wish-link">Link</Label>
        <Input
          id="wish-link"
          data-testid="wish-link"
          bind:value={url}
          inputmode="url"
          placeholder="https://"
          autocomplete="off"
        />
      </div>

      <div class="space-y-1.5">
        <div class="flex items-center justify-between">
          <Label for="wish-note">Note</Label>
          <span class="text-xs text-muted-foreground" data-testid="wish-note-counter">{note.length}/{MAX_NOTE_LENGTH}</span>
        </div>
        <Textarea id="wish-note" data-testid="wish-note" bind:value={note} maxlength={MAX_NOTE_LENGTH} rows={3} />
      </div>

      {#if error}
        <p class="text-sm text-destructive" role="alert" data-testid="wish-error">{error}</p>
      {/if}

      <Dialog.Footer>
        <Button type="button" variant="outline" data-testid="wish-cancel" onclick={() => (open = false)}>Cancel</Button>
        <Button type="submit" data-testid="wish-save" disabled={saving}>Save</Button>
      </Dialog.Footer>
    </form>
  </Dialog.Content>
</Dialog.Root>
