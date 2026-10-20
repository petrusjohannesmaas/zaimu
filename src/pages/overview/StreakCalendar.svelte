<script lang="ts">
  import { onMount } from 'svelte';
  import { Flame } from '@lucide/svelte';
  import * as Dialog from '$lib/components/ui/dialog';
  import { Button } from '$lib/components/ui/button';
  import { api, type StreakSummary } from '$lib/api';
  import { formatLongDate, today } from '$lib/dates';
  import { monthName } from '$lib/entries';
  import { monthGrid, type StreakDay } from '$lib/streak';

  let {
    open = $bindable(false),
    month,
    onchange,
    todayDay = today(),
  }: {
    open?: boolean;
    month: string;
    onchange?: () => void | Promise<void>;
    todayDay?: string;
  } = $props();

  let summary = $state<StreakSummary | null>(null);
  let error = $state('');
  let busy = $state(false);

  const weeks = $derived(
    summary ? monthGrid(summary.month, summary.days, summary.quietDays, todayDay) : [],
  );

  function messageOf(value: unknown): string {
    if (value && typeof value === 'object' && 'message' in value) return String(value.message);
    return String(value);
  }

  async function reload() {
    try {
      summary = await api.streakSummary(month);
      error = '';
    } catch (value) {
      error = messageOf(value);
    }
  }

  onMount(reload);

  function canToggle(day: StreakDay): boolean {
    // A day with an entry is already counted, and its mark would not be needed.
    return !day.future && !(day.counted && !day.quiet);
  }

  async function toggle(day: StreakDay) {
    if (!canToggle(day) || busy) return;
    busy = true;
    error = '';
    try {
      if (day.quiet) await api.unmarkQuietDay(day.date);
      else await api.markQuietDay(day.date);
      summary = await api.streakSummary(month);
      await onchange?.();
    } catch (value) {
      error = messageOf(value);
    } finally {
      busy = false;
    }
  }

  function label(day: StreakDay): string {
    const state = day.quiet ? 'nothing spent' : day.counted ? 'entry' : 'nothing logged';
    return `${formatLongDate(day.date)}, ${state}${day.today ? ', today' : ''}`;
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="sm:max-w-md" data-testid="streak-dialog">
    <Dialog.Header>
      <Dialog.Title class="flex items-center gap-2">
        <Flame class="size-5" />
        Streak
      </Dialog.Title>
      <Dialog.Description>{monthName(month)}</Dialog.Description>
    </Dialog.Header>

    {#if summary}
      <div class="flex items-baseline gap-2">
        <span class="text-3xl font-semibold" data-testid="streak-dialog-current">{summary.current}</span>
        <span class="text-sm text-muted-foreground">{summary.current === 1 ? 'day' : 'days'}</span>
      </div>
      <p class="text-sm text-muted-foreground" data-testid="streak-longest">
        Longest streak: {summary.longest} {summary.longest === 1 ? 'day' : 'days'}
      </p>

      <div class="mt-2 grid grid-cols-7 gap-1 text-center text-xs text-muted-foreground">
        {#each ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as name}
          <span class="py-1">{name}</span>
        {/each}
        {#each weeks as week}
          {#each week as day}
            {#if day}
              <button
                type="button"
                class="relative grid aspect-square place-items-center rounded-lg text-sm transition-colors {day.future
                  ? 'text-muted-foreground/40'
                  : day.counted
                    ? 'bg-[var(--accent-bg)] font-medium text-white'
                    : 'hover:bg-muted'} {day.today ? 'ring-2 ring-[var(--accent-bg)] ring-offset-1 ring-offset-background' : ''}"
                data-testid="streak-day-{day.date}"
                data-counted={day.counted}
                data-quiet={day.quiet}
                data-today={day.today}
                data-future={day.future}
                aria-label={label(day)}
                aria-pressed={day.quiet}
                disabled={!canToggle(day) || busy}
                onclick={() => toggle(day)}
              >
                {day.day}
                {#if day.quiet}
                  <span
                    class="absolute bottom-1 size-1 rounded-full bg-white"
                    data-testid="streak-quiet-mark"
                    aria-hidden="true"
                  ></span>
                {/if}
              </button>
            {:else}
              <span></span>
            {/if}
          {/each}
        {/each}
      </div>

      <p class="text-xs text-muted-foreground">
        Click today or a past day to mark it "Nothing spent". A filled day is logged. A dot marks a day with nothing spent.
      </p>

      {#if error}
        <p class="text-sm text-destructive" role="alert" data-testid="streak-error">{error}</p>
      {/if}
    {:else if error}
      <p class="text-sm text-destructive" role="alert" data-testid="streak-error">{error}</p>
    {:else}
      <p class="text-sm text-muted-foreground" data-testid="streak-loading">Loading the calendar…</p>
    {/if}

    <Dialog.Footer>
      <Button variant="outline" data-testid="streak-close" onclick={() => (open = false)}>Close</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
