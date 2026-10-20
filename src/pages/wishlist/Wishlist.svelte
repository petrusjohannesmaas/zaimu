<script lang="ts">
  import { Plus, Star } from '@lucide/svelte';
  import { Button } from '$lib/components/ui/button';
  import { api, type Pots, type Wish } from '$lib/api';
  import { entriesStore } from '$lib/entries.svelte';
  import { formatMoney } from '$lib/money';
  import ConfirmDialog from '../../components/ConfirmDialog.svelte';
  import WishCard from './WishCard.svelte';
  import WishForm from './WishForm.svelte';

  const MAX_ACTIVE = 3;

  let wishes = $state<Wish[]>([]);
  let pots = $state<Pots>({ generalCents: 0, wishFundCents: 0 });
  let loaded = $state(false);
  let error = $state('');
  let formOpen = $state(false);
  let editing = $state<Wish | null>(null);
  let confirming = $state<Wish | null>(null);
  let confirmOpen = $state(false);
  let dragging = $state<number | null>(null);
  // The order the last load returned, so a click on a handle saves nothing.
  let savedOrder = $state<number[]>([]);

  const atLimit = $derived(wishes.length >= MAX_ACTIVE);

  function messageOf(value: unknown): string {
    if (value && typeof value === 'object' && 'message' in value) return String(value.message);
    return String(value);
  }

  async function load() {
    try {
      const [nextWishes, nextPots] = await Promise.all([api.listWishes(), api.savingsSummary()]);
      wishes = nextWishes;
      pots = nextPots;
      savedOrder = nextWishes.map((wish) => wish.id);
      error = '';
    } catch (value) {
      error = messageOf(value);
    } finally {
      loaded = true;
    }
  }

  // Reloads when the page opens and after any entry changes the fund.
  $effect(() => {
    void entriesStore.version;
    void load();
  });

  function openAdd() {
    editing = null;
    formOpen = true;
  }

  function openEdit(wish: Wish) {
    editing = wish;
    formOpen = true;
  }

  async function remove() {
    if (!confirming) return;
    try {
      await api.deleteWish(confirming.id);
      entriesStore.changed();
      await load();
      error = '';
    } catch (value) {
      error = messageOf(value);
    } finally {
      confirming = null;
    }
  }

  // Dragging a handle moves the wish to the card under the pointer. The order
  // is saved when the pointer lifts. There is no pointer capture, so the
  // synthetic events of an end-to-end run reach the window.
  function startDrag(_event: PointerEvent, wish: Wish) {
    dragging = wish.id;
  }

  function moveDrag(event: PointerEvent) {
    if (dragging === null) return;
    const over = (document.elementFromPoint(event.clientX, event.clientY) as HTMLElement | null)?.closest<HTMLElement>(
      '[data-wish-id]',
    );
    const targetId = Number(over?.dataset.wishId);
    if (!targetId || targetId === dragging) return;
    const from = wishes.findIndex((wish) => wish.id === dragging);
    const to = wishes.findIndex((wish) => wish.id === targetId);
    if (from < 0 || to < 0) return;
    const next = [...wishes];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    wishes = next;
  }

  async function endDrag() {
    if (dragging === null) return;
    dragging = null;
    const ids = wishes.map((wish) => wish.id);
    if (ids.join() === savedOrder.join()) return;
    try {
      await api.reorderWishes(ids);
      await load();
    } catch (value) {
      error = messageOf(value);
      await load();
    }
  }
</script>

<svelte:window onpointermove={moveDrag} onpointerup={endDrag} />

<section class="p-8" data-testid="wishlist-page">
  <header class="flex items-start justify-between gap-4">
    <div>
      <h1 class="text-2xl font-semibold">Wishlist</h1>
      <p class="mt-1 text-sm text-muted-foreground">Up to three wishes, funded in order from the wish fund.</p>
    </div>
    <div class="rounded-xl bg-muted px-4 py-3 text-right">
      <p class="text-xs text-muted-foreground">Wish fund</p>
      <p class="mt-1 text-2xl font-semibold" data-testid="wishlist-fund">{formatMoney(pots.wishFundCents)}</p>
    </div>
  </header>

  {#if error}
    <p class="mt-4 text-sm text-destructive" role="alert" data-testid="wishlist-error">{error}</p>
  {/if}

  {#if loaded && wishes.length === 0}
    <div class="mt-8 grid place-items-center rounded-2xl border border-dashed border-border px-6 py-14 text-center" data-testid="wish-empty">
      <Star size={28} strokeWidth={1.5} class="text-muted-foreground" aria-hidden="true" />
      <p class="mt-3 font-medium">No wishes yet</p>
      <p class="mt-1 max-w-sm text-sm text-muted-foreground">Add up to three things you are saving for. The wish fund fills the first one first.</p>
    </div>
  {:else}
    <ul class="mt-6 space-y-3">
      {#each wishes as wish, index (wish.id)}
        <li>
          <WishCard
            {wish}
            position={index + 1}
            dragging={dragging === wish.id}
            ondragstart={startDrag}
            onedit={openEdit}
            ondelete={(item) => {
              confirming = item;
              confirmOpen = true;
            }}
            onerror={(message) => (error = message)}
          />
        </li>
      {/each}
    </ul>
  {/if}

  <div class="mt-5 flex items-center gap-3">
    <Button data-testid="add-wish" disabled={atLimit} onclick={openAdd}>
      <Plus />
      Add wish
    </Button>
    {#if atLimit}
      <p class="text-sm text-muted-foreground" data-testid="wish-limit">Buy or remove a wish to add another</p>
    {/if}
  </div>
</section>

{#if formOpen}
  <WishForm bind:open={formOpen} wish={editing} onsaved={load} />
{/if}

<ConfirmDialog
  bind:open={confirmOpen}
  title="Delete this wish?"
  message="Its money flows to the wishes after it. This cannot be undone."
  confirmLabel="Delete"
  onconfirm={remove}
/>
