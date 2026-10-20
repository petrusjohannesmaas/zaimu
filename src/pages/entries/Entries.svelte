<script lang="ts">
  import { ChevronLeft, ChevronRight, Flame, Plus, Search, Star } from '@lucide/svelte';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { api, type Category, type Entry, type EntryFilters } from '$lib/api';
  import { formatShortDate, today } from '$lib/dates';
  import {
    ENVELOPES,
    NO_FILTERS,
    addMonths,
    filterEntries,
    groupByDay,
    isCurrentMonth,
    monthName,
    monthOf,
  } from '$lib/entries';
  import { entriesStore } from '$lib/entries.svelte';
  import { formatMoney } from '$lib/money';
  import EntryForm from '../../components/EntryForm.svelte';

  let month = $state(monthOf(today()));
  let entries = $state<Entry[]>([]);
  let categories = $state<Category[]>([]);
  let error = $state('');
  let filters = $state<EntryFilters>({ ...NO_FILTERS });
  let formOpen = $state(false);
  let editing = $state<Entry | null>(null);

  const shown = $derived(groupByDay(filterEntries(entries, filters)));

  function messageOf(value: unknown): string {
    if (value && typeof value === 'object' && 'message' in value) return String(value.message);
    return String(value);
  }

  async function load(forMonth: string) {
    error = '';
    try {
      entries = await api.listEntries(forMonth);
    } catch (value) {
      entries = [];
      error = messageOf(value);
    }
    if (categories.length === 0) {
      try {
        categories = await api.listCategories();
      } catch (value) {
        categories = [];
        error = error || messageOf(value);
      }
    }
  }

  $effect(() => {
    const current = month;
    void entriesStore.version;
    void load(current);
  });

  function openAdd() {
    editing = null;
    formOpen = true;
  }

  function openEdit(entry: Entry) {
    editing = entry;
    formOpen = true;
  }
</script>

<section class="p-8">
  <div class="flex items-center justify-between gap-4">
    <h1 class="text-2xl font-semibold">Entries</h1>
    <Button data-testid="add-entry" onclick={openAdd}>
      <Plus />
      Add entry
    </Button>
  </div>

  <div class="mt-6 flex items-center gap-3">
    <Button variant="outline" size="icon" aria-label="Previous month" data-testid="previous-month" onclick={() => (month = addMonths(month, -1))}>
      <ChevronLeft />
    </Button>
    <span class="min-w-40 text-center text-lg font-medium" data-testid="month-label">{monthName(month)}</span>
    <Button
      variant="outline"
      size="icon"
      aria-label="Next month"
      data-testid="next-month"
      disabled={isCurrentMonth(month, today())}
      onclick={() => (month = addMonths(month, 1))}
    >
      <ChevronRight />
    </Button>
  </div>

  <div class="mt-6 flex flex-wrap items-center gap-3">
    <select
      class="border-input h-8 rounded-lg border bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      aria-label="Filter by envelope"
      data-testid="filter-envelope"
      bind:value={filters.envelope}
    >
      <option value="all">All envelopes</option>
      {#each ENVELOPES as item (item.id)}
        <option value={item.id}>{item.name}</option>
      {/each}
    </select>
    <select
      class="border-input h-8 rounded-lg border bg-transparent px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
      aria-label="Filter by category"
      data-testid="filter-category"
      bind:value={filters.categoryId}
    >
      <option value="all">All categories</option>
      {#each categories as category (category.id)}
        <option value={category.id}>{category.name}</option>
      {/each}
    </select>
    <div class="relative min-w-56 flex-1">
      <Search class="absolute top-2 left-2.5 size-4 text-muted-foreground" />
      <Input class="pl-8" placeholder="Search notes" aria-label="Search notes" data-testid="filter-search" bind:value={filters.search} />
    </div>
  </div>

  {#if error}
    <p class="mt-6 text-sm text-destructive" role="alert" data-testid="entries-error">{error}</p>
  {:else if shown.length === 0}
    <p class="mt-10 text-sm text-muted-foreground" data-testid="entries-empty">No entries for {monthName(month)}.</p>
  {:else}
    <div class="mt-6 space-y-6">
      {#each shown as group (group.date)}
        <section data-testid="day-group">
          <header class="flex items-center justify-between border-b border-border pb-2">
            <span class="text-sm font-medium">{formatShortDate(group.date)}</span>
            <span class="text-sm font-medium" data-testid="day-total">
              {group.isReceived ? '+' : ''}{formatMoney(group.totalCents)}
            </span>
          </header>
          <ul>
            {#each group.entries as entry (entry.id)}
              <li>
                <button
                  type="button"
                  class="flex w-full items-center gap-3 px-1 py-2.5 text-left transition-colors hover:bg-muted/60 focus-visible:outline-ring"
                  data-testid="entry-row"
                  onclick={() => openEdit(entry)}
                >
                  <span class="min-w-0 flex-1">
                    <span class="block truncate text-sm">{entry.note || entry.categoryName}</span>
                    <span class="block text-xs text-muted-foreground">
                      {entry.categoryName}{entry.envelope ? ` · ${entry.envelope}` : ''}
                    </span>
                  </span>
                  {#if entry.wishId}
                    <span
                      role="img"
                      aria-label="Saved for a wish"
                      title="Saved for a wish"
                      class="text-muted-foreground"
                      data-testid="entry-star"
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
                      data-testid="entry-flame"
                    >
                      <Flame size={14} />
                    </span>
                  {/if}
                  <span class="text-sm font-medium" data-testid="entry-amount">
                    {entry.kind === 'received' ? '+' : ''}{formatMoney(entry.amountCents)}
                  </span>
                </button>
              </li>
            {/each}
          </ul>
        </section>
      {/each}
    </div>
  {/if}
</section>

{#if formOpen}
  <EntryForm bind:open={formOpen} entry={editing} />
{/if}
