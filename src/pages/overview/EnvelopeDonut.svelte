<script lang="ts">
  import { PieChart } from 'layerchart';
  import { Card } from '$lib/components/ui/card';
  import type { MonthSummary } from '$lib/api';
  import { formatMoney } from '$lib/money';
  import Icon from '../../components/Icon.svelte';
  import { ENVELOPE_COLOURS, ENVELOPE_LABELS } from '$lib/overview';

  let { summary }: { summary: MonthSummary } = $props();

  const slices = $derived(
    summary.envelopes.map((total) => ({
      envelope: total.envelope,
      label: ENVELOPE_LABELS[total.envelope],
      cents: total.cents,
    })),
  );
  // The query returns the envelopes in this fixed order, so the range lines up.
  const colours = $derived(summary.envelopes.map((total) => ENVELOPE_COLOURS[total.envelope]));
</script>

<Card class="flex flex-col p-5" data-testid="envelope-donut">
  <h2 class="text-lg font-medium">By envelope</h2>
  <div class="mt-4 flex items-center gap-5">
    <div class="relative size-[150px] shrink-0">
      {#if summary.spentCents > 0}
        <PieChart
          data={slices}
          key="envelope"
          value="cents"
          cRange={colours}
          innerRadius={0.64}
          outerRadius={75}
          width={150}
          height={150}
          legend={false}
          tooltipContext={false}
        />
        <div class="pointer-events-none absolute inset-0 grid place-content-center text-center">
          <span class="text-xs text-muted-foreground">Spent</span>
          <span class="text-lg font-semibold" data-testid="donut-total">{formatMoney(summary.spentCents)}</span>
        </div>
      {:else}
        <div class="grid size-full place-items-center rounded-full border-[18px] border-muted text-center">
          <span class="text-base font-semibold" data-testid="donut-total">{formatMoney(0)}</span>
        </div>
      {/if}
    </div>

    <div class="min-w-0 flex-1 space-y-3">
      <p class="text-xs font-medium tracking-wide text-muted-foreground uppercase">Top categories</p>
      {#if summary.topCategories.length === 0}
        <p class="text-sm text-muted-foreground" data-testid="top-categories-empty">No spending yet.</p>
      {:else}
        <ul class="space-y-2" data-testid="top-categories">
          {#each summary.topCategories as category (category.name)}
            <li class="flex items-center gap-2 text-sm">
              <Icon name={category.icon} size={16} />
              <span class="min-w-0 flex-1 truncate">{category.name}</span>
              <span class="font-medium">{formatMoney(category.cents)}</span>
            </li>
          {/each}
        </ul>
      {/if}
    </div>
  </div>
</Card>
