<script lang="ts">
  import { Church } from '@lucide/svelte';
  import { Card } from '$lib/components/ui/card';
  import type { TithingSummary } from '$lib/api';
  import { formatMoney } from '$lib/money';

  let { summary }: { summary: TithingSummary } = $props();

  const percent = $derived(`${(summary.percentTenths / 10).toFixed(1)}%`);
  // The bar runs from 0 to 20% of income, so the 10% marker sits halfway.
  const fill = $derived(Math.min(100, Math.max(0, (summary.percentTenths / 200) * 100)));
</script>

<Card class="flex flex-col p-5" data-testid="tithing-block">
  <div class="flex items-center gap-2">
    <Church size={18} />
    <h2 class="text-lg font-medium">{summary.categoryName}</h2>
  </div>

  {#if summary.incomeCents === 0}
    <p class="mt-4 text-sm text-muted-foreground" data-testid="tithing-no-income">No income logged yet</p>
  {:else}
    <p class="mt-4 text-3xl font-semibold" data-testid="tithing-percent">{percent}</p>
    <p class="text-sm text-muted-foreground">
      of <span data-testid="tithing-income">{formatMoney(summary.incomeCents)}</span> income
    </p>

    <div
      class="relative mt-5 h-2 rounded-full bg-muted"
      role="img"
      aria-label="{percent} of income, 10% target"
      data-testid="tithing-bar"
    >
      <div class="h-2 rounded-full bg-[var(--accent-bg)]" style="width: {fill}%"></div>
      <span class="absolute -top-1 left-1/2 h-4 w-px -translate-x-1/2 bg-foreground/60" aria-hidden="true"></span>
      <span class="absolute top-3 left-1/2 -translate-x-1/2 text-[10px] text-muted-foreground">10%</span>
    </div>

    <p class="mt-6 text-sm font-medium" data-testid="tithing-remaining">
      {summary.reached ? 'Target reached' : `${formatMoney(summary.remainingCents)} to reach 10%`}
    </p>
  {/if}
</Card>
