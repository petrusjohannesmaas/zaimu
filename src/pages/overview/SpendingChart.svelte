<script lang="ts">
  import { AreaChart } from 'layerchart';
  import { ChartContainer, type ChartConfig } from '$lib/components/ui/chart';
  import { Card } from '$lib/components/ui/card';
  import type { MonthSummary } from '$lib/api';
  import { formatMoney } from '$lib/money';
  import { chartPoints } from '$lib/overview';

  let { summary }: { summary: MonthSummary } = $props();

  const points = $derived(chartPoints(summary));
  const highest = $derived(Math.max(1, ...points.map((point) => point.current ?? 0), ...points.map((point) => point.previous ?? 0)));

  const chartConfig: ChartConfig = {
    current: { label: 'This month', color: 'var(--accent-bg)' },
    previous: { label: 'Last month', color: 'var(--muted-foreground)' },
  };
</script>

<Card class="flex h-full flex-col p-5" data-testid="spending-chart">
  <div class="flex items-start justify-between gap-3">
    <div>
      <h2 class="text-lg font-medium">Spending</h2>
      <p class="text-sm text-muted-foreground">Cumulative by day</p>
    </div>
    <div class="flex flex-col items-end gap-1">
      <span class="text-lg font-semibold" data-testid="chart-total">{formatMoney(summary.spentCents)}</span>
      <div class="flex items-center gap-4 text-xs text-muted-foreground">
        <span class="flex items-center gap-1.5">
          <span class="h-2 w-2 rounded-full bg-[var(--accent-bg)]"></span>
          This month
        </span>
        <span class="flex items-center gap-1.5">
          <span class="h-px w-4 border-t-2 border-dashed border-muted-foreground"></span>
          Last month
        </span>
      </div>
    </div>
  </div>

  <ChartContainer config={chartConfig} class="mt-2 aspect-auto min-h-[170px] w-full flex-1">
    <AreaChart
      data={points}
      x="day"
      y="current"
      series={[
        { key: 'current', label: 'This month', value: 'current', color: 'var(--accent-bg)' },
        {
          key: 'previous',
          label: 'Last month',
          value: 'previous',
          color: 'var(--muted-foreground)',
          props: { fill: 'transparent', line: { class: 'previous-month-line' } },
        },
      ]}
      seriesLayout="overlap"
      xDomain={[1, Math.max(points.length, 2)]}
      yDomain={[0, highest]}
      legend={false}
      points={false}
      padding={{ top: 8, right: 8, bottom: 20, left: 56 }}
      props={{
        xAxis: { ticks: 6 },
        yAxis: { format: (value: number) => `R${Math.round(value / 100).toLocaleString('en-US')}` },
      }}
    />
  </ChartContainer>
</Card>
