<script lang="ts">
  import { Flame, Scale } from '@lucide/svelte';
  import { Button } from '$lib/components/ui/button';
  import { api, type Pots, type RebalancePreview, type WishRef } from '$lib/api';
  import { entriesStore } from '$lib/entries.svelte';
  import { formatMoney } from '$lib/money';
  import burnImage from '../../assets/illustrations/burn-savings.webp';
  import EntryForm from '../../components/EntryForm.svelte';
  import Overlay from '../../components/Overlay.svelte';
  import { pickBurnMessage } from '../../content/burn-messages';
  import BurnForm from './BurnForm.svelte';
  import RebalanceDialog from './RebalanceDialog.svelte';

  let pots = $state<Pots>({ generalCents: 0, wishFundCents: 0 });
  let loaded = $state(false);
  let error = $state('');
  let burnOpen = $state(false);
  let burnFormOpen = $state(false);
  let burnMessage = $state('');
  let lostWishes = $state<WishRef[]>([]);
  let surpriseOpen = $state(false);
  let surpriseCategoryId = $state<number | null>(null);
  let rebalanceOpen = $state(false);
  let preview = $state<RebalancePreview | null>(null);

  const total = $derived(pots.generalCents + pots.wishFundCents);

  function messageOf(value: unknown): string {
    if (value && typeof value === 'object' && 'message' in value) return String(value.message);
    return String(value);
  }

  async function load() {
    try {
      pots = await api.savingsSummary();
      error = '';
    } catch (value) {
      error = messageOf(value);
    } finally {
      loaded = true;
    }
  }

  // Reloads when the section opens and after any entry changes.
  $effect(() => {
    void entriesStore.version;
    void load();
  });

  function openBurn() {
    burnMessage = pickBurnMessage();
    lostWishes = [];
    burnOpen = true;
  }

  async function openSurprise() {
    try {
      const categories = await api.listCategories();
      const surprise =
        categories.find((item) => item.kind === 'spending' && !item.archived && item.defaultEnvelope === 'surprise') ??
        categories.find((item) => item.kind === 'spending' && !item.archived);
      surpriseCategoryId = surprise?.id ?? null;
      surpriseOpen = true;
    } catch (value) {
      error = messageOf(value);
    }
  }

  async function openRebalance() {
    try {
      preview = await api.rebalancePreview();
      rebalanceOpen = true;
    } catch (value) {
      error = messageOf(value);
    }
  }

  async function confirmRebalance() {
    try {
      await api.rebalance();
      entriesStore.changed();
      await load();
    } catch (value) {
      error = messageOf(value);
    }
  }

  function onburned(result: { lostWishes: WishRef[] }) {
    burnFormOpen = false;
    lostWishes = result.lostWishes;
    entriesStore.changed();
    void load();
  }
</script>

<section class="p-8" data-testid="savings-page">
  <h1 class="text-2xl font-semibold">Savings</h1>
  <div class="mt-8 max-w-2xl space-y-8">
    <section>
      <h2 class="text-lg font-medium">Savings pots</h2>
      <p class="mt-1 text-sm text-muted-foreground">Every saving splits 40% to the wish fund and 60% to general savings.</p>
      <div class="mt-3 grid grid-cols-2 gap-4">
        <div class="rounded-xl bg-muted px-4 py-3">
          <p class="text-xs text-muted-foreground">General savings</p>
          <p class="mt-1 text-2xl font-semibold" data-testid="savings-general">{formatMoney(pots.generalCents)}</p>
        </div>
        <div class="rounded-xl bg-muted px-4 py-3">
          <p class="text-xs text-muted-foreground">Wish fund</p>
          <p class="mt-1 text-2xl font-semibold" data-testid="savings-wish-fund">{formatMoney(pots.wishFundCents)}</p>
        </div>
      </div>
    </section>

    <section>
      <h2 class="text-lg font-medium">Burn savings</h2>
      <p class="mt-1 text-sm text-muted-foreground">For a real need that cannot wait. General savings go first, then the wish fund.</p>
      <Button class="mt-3" data-testid="burn-savings-button" disabled={!loaded || total === 0} onclick={openBurn}>
        <Flame />
        Burn savings
      </Button>
      {#if loaded && total === 0}
        <p class="mt-3 text-sm text-muted-foreground" data-testid="zero-savings-message">
          No savings to draw on right now. Log it as an ordinary Surprise entry instead.
        </p>
        <Button class="mt-2" variant="outline" data-testid="log-surprise-entry" onclick={openSurprise}>
          Log a Surprise entry
        </Button>
      {/if}
    </section>

    <section>
      <h2 class="text-lg font-medium">Rebalance</h2>
      <p class="mt-1 text-sm text-muted-foreground">Move both pots back to a 40/60 split.</p>
      <Button class="mt-3" variant="outline" data-testid="rebalance-button" disabled={!loaded || total === 0} onclick={openRebalance}>
        <Scale />
        Rebalance savings
      </Button>
    </section>

    {#if error}
      <p class="text-sm text-destructive" role="alert" data-testid="savings-error">{error}</p>
    {/if}
  </div>
</section>

<Overlay bind:open={burnOpen} title="Burn savings">
  <img src={burnImage} alt="" class="h-56 w-auto max-w-full object-contain" />
  <p class="max-w-xl text-2xl font-medium" data-testid="burn-overlay-message">{burnMessage}</p>
  <p class="text-sm text-muted-foreground">
    General savings {formatMoney(pots.generalCents)} · Wish fund {formatMoney(pots.wishFundCents)}
  </p>
  {#if lostWishes.length > 0}
    <p class="text-sm" data-testid="burn-lost-wishes">
      This burn took progress from {lostWishes.map((wish) => wish.title).join(', ')}.
    </p>
  {/if}
  <div class="flex flex-wrap justify-center gap-3">
    <Button data-testid="burn-start" onclick={() => (burnFormOpen = true)}>Log what it paid for</Button>
    <Button variant="outline" data-testid="burn-close" onclick={() => (burnOpen = false)}>Close</Button>
  </div>
</Overlay>

{#if burnFormOpen}
  <BurnForm bind:open={burnFormOpen} {pots} onsaved={onburned} />
{/if}

{#if surpriseOpen}
  <EntryForm bind:open={surpriseOpen} presetCategoryId={surpriseCategoryId} />
{/if}

{#if rebalanceOpen && preview}
  <RebalanceDialog bind:open={rebalanceOpen} {preview} onconfirm={confirmRebalance} />
{/if}
