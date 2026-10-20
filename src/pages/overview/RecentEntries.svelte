<script lang="ts">
  import { ChevronRight, Flame, Star } from '@lucide/svelte';
  import { Card } from '$lib/components/ui/card';
  import type { Entry } from '$lib/api';
  import { formatShortDate } from '$lib/dates';
  import { formatMoney } from '$lib/money';
  import Icon from '../../components/Icon.svelte';

  let { entries, onviewall }: { entries: Entry[]; onviewall: () => void } = $props();
</script>

<Card class="flex flex-col p-5" data-testid="recent-entries">
  <div class="flex items-center justify-between">
    <h2 class="text-lg font-medium">Recent entries</h2>
    <button
      type="button"
      class="flex items-center gap-1 text-sm text-muted-foreground transition-colors hover:text-foreground"
      data-testid="view-all-entries"
      onclick={onviewall}
    >
      View all
      <ChevronRight size={16} />
    </button>
  </div>

  {#if entries.length === 0}
    <p class="mt-6 text-sm text-muted-foreground" data-testid="recent-empty">No entries this month yet.</p>
  {:else}
    <ul class="mt-3 divide-y divide-border">
      {#each entries as entry (entry.id)}
        <li class="flex items-center gap-3 py-2.5" data-testid="recent-entry">
          <span class="grid size-9 shrink-0 place-items-center rounded-xl bg-muted">
            <Icon name={entry.icon} size={17} />
          </span>
          <span class="min-w-0 flex-1">
            <span class="block truncate text-sm">{entry.note || entry.categoryName}</span>
            <span class="block text-xs text-muted-foreground">{formatShortDate(entry.date)} · {entry.categoryName}</span>
          </span>
          {#if entry.wishId}
            <span
              role="img"
              aria-label="Saved for a wish"
              title="Saved for a wish"
              class="text-muted-foreground"
              data-testid="recent-star"
            >
              <Star size={14} />
            </span>
          {/if}
          {#if entry.fromSavings}
            <span
              role="img"
              aria-label="Paid from savings"
              title="Paid from savings"
              class="text-muted-foreground"
              data-testid="recent-flame"
            >
              <Flame size={14} />
            </span>
          {/if}
          <span class="text-sm font-medium" data-testid="recent-amount">
            {entry.kind === 'received' ? '+' : ''}{formatMoney(entry.amountCents)}
          </span>
        </li>
      {/each}
    </ul>
  {/if}
</Card>
