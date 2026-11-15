<script lang="ts">
  import { PiggyBank, Plus, Star } from '@lucide/svelte';
  import { Button } from '$lib/components/ui/button';
  import { api, type BoughtWish, type BuyResult, type Pots, type Wish } from '$lib/api';
  import { formatShortDate } from '$lib/dates';
  import { entriesStore } from '$lib/entries.svelte';
  import { playGiveAway, prefersReducedMotion } from '$lib/give-away';
  import { formatMoney } from '$lib/money';
  import { wishesStore } from '$lib/wishes.svelte';
  import ConfirmDialog from '../../components/ConfirmDialog.svelte';
  import BuyWishForm from './BuyWishForm.svelte';
  import WishCard from './WishCard.svelte';
  import WishForm from './WishForm.svelte';

  const MAX_ACTIVE = 3;

  let wishes = $state<Wish[]>([]);
  let bought = $state<BoughtWish[]>([]);
  let pots = $state<Pots>({ generalCents: 0, wishFundCents: 0 });
  let loaded = $state(false);
  let error = $state('');
  let formOpen = $state(false);
  let editing = $state<Wish | null>(null);
  let buyOpen = $state(false);
  let buying = $state<Wish | null>(null);
  let confirming = $state<Wish | null>(null);
  let confirmOpen = $state(false);
  let puttingBack = $state<BoughtWish | null>(null);
  let putBackOpen = $state(false);
  let dragging = $state<number | null>(null);
  let savedTitle = $state('');
  let savedTimer: ReturnType<typeof setTimeout> | undefined;
  // The order the last load returned, so a click on a handle saves nothing.
  let savedOrder = $state<number[]>([]);

  const atLimit = $derived(wishes.length >= MAX_ACTIVE);

  function messageOf(value: unknown): string {
    if (value && typeof value === 'object' && 'message' in value) return String(value.message);
    return String(value);
  }

  async function load() {
    try {
      const [nextWishes, nextPots, nextBought] = await Promise.all([
        api.listWishes(),
        api.savingsSummary(),
        api.listBoughtWishes(),
      ]);
      wishes = nextWishes;
      pots = nextPots;
      bought = nextBought;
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

  async function afterWishChange() {
    await wishesStore.refresh();
    await load();
  }

  function openAdd() {
    editing = null;
    formOpen = true;
  }

  function openEdit(wish: Wish) {
    editing = wish;
    formOpen = true;
  }

  function openBuy(wish: Wish) {
    buying = wish;
    buyOpen = true;
  }

  async function remove() {
    if (!confirming) return;
    try {
      await api.deleteWish(confirming.id);
      entriesStore.changed();
      await afterWishChange();
      error = '';
    } catch (value) {
      error = messageOf(value);
    } finally {
      confirming = null;
    }
  }

  function flashSaved(title: string) {
    savedTitle = title;
    clearTimeout(savedTimer);
    savedTimer = setTimeout(() => {
      savedTitle = '';
    }, 4_000);
  }

  async function onBought(_result: BuyResult) {
    const title = buying?.title ?? 'this wish';
    buying = null;
    entriesStore.changed();
    await afterWishChange();
    flashSaved(title);
  }

  async function putBack() {
    if (!puttingBack) return;
    try {
      await api.putBack(puttingBack.id);
      entriesStore.changed();
      await afterWishChange();
      error = '';
    } catch (value) {
      error = messageOf(value);
    } finally {
      puttingBack = null;
    }
  }

  async function giveAway(wish: BoughtWish, event: MouseEvent) {
    const card = (event.currentTarget as HTMLElement | null)?.closest<HTMLElement>('[data-bought-id]');
    if (card) await playGiveAway(card, prefersReducedMotion());
    try {
      await api.giveAway(wish.id);
      await afterWishChange();
      error = '';
    } catch (value) {
      error = messageOf(value);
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
      await afterWishChange();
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
    <div class="flex items-center gap-3 rounded-xl bg-muted px-4 py-3">
      <span class="grid size-10 place-items-center rounded-lg bg-[var(--accent-bg)] text-[var(--primary-foreground)]">
        <PiggyBank size={20} />
      </span>
      <div class="text-right">
        <p class="text-xs text-muted-foreground">Wish fund</p>
        <p class="mt-1 text-2xl font-semibold" data-testid="wishlist-fund">{formatMoney(pots.wishFundCents)}</p>
      </div>
    </div>
  </header>

  {#if error}
    <p class="mt-4 text-sm text-destructive" role="alert" data-testid="wishlist-error">{error}</p>
  {/if}

  {#if savedTitle}
    <p class="mt-3 text-sm font-medium" data-testid="saved-for-this">You saved for this</p>
  {/if}

  {#if loaded && wishes.length === 0}
    <div class="mt-8 grid place-items-center rounded-2xl border border-dashed border-border px-6 py-14 text-center" data-testid="wish-empty">
      <Star size={28} strokeWidth={1.5} class="text-muted-foreground" aria-hidden="true" />
      <p class="mt-3 font-medium">{bought.length > 0 ? 'No active wishes' : 'No wishes yet'}</p>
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
            onbuy={openBuy}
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

  {#if bought.length > 0}
    <section class="mt-8" data-testid="bought-section">
      <h2 class="text-lg font-medium">Bought</h2>
      <ul class="mt-3 space-y-2">
        {#each bought as item (item.id)}
          <li
            class="relative flex items-center gap-3 rounded-xl border border-border px-4 py-3"
            data-bought-id={item.id}
            data-testid="bought-wish"
          >
            <Star size={18} class="text-muted-foreground" aria-hidden="true" />
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm font-medium" data-testid="bought-title">{item.title}</p>
              <p class="text-xs text-muted-foreground">
                {formatMoney(item.priceCents)} · Bought {formatShortDate(item.boughtOn)}
              </p>
            </div>
            <Button
              variant="outline"
              size="sm"
              data-testid="put-back"
              disabled={atLimit}
              onclick={() => {
                puttingBack = item;
                putBackOpen = true;
              }}
            >
              Put back
            </Button>
            <Button variant="ghost" size="sm" data-testid="give-away" onclick={(event) => giveAway(item, event)}>
              Give away
            </Button>
          </li>
        {/each}
      </ul>
      {#if atLimit}
        <p class="mt-2 text-xs text-muted-foreground" data-testid="put-back-disabled">
          Put back is disabled while three wishes are active.
        </p>
      {/if}
    </section>
  {/if}
</section>

{#if formOpen}
  <WishForm bind:open={formOpen} wish={editing} onsaved={afterWishChange} />
{/if}

{#if buyOpen && buying}
  <BuyWishForm bind:open={buyOpen} wish={buying} onsaved={onBought} />
{/if}

<ConfirmDialog
  bind:open={confirmOpen}
  title="Delete this wish?"
  message="Its money flows to the wishes after it. This cannot be undone."
  confirmLabel="Delete"
  onconfirm={remove}
/>

<ConfirmDialog
  bind:open={putBackOpen}
  title="Put this wish back?"
  message="Its entry will be deleted and the money returns to the wish fund."
  confirmLabel="Put back"
  onconfirm={putBack}
/>
