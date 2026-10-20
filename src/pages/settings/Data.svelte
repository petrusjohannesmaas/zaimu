<script lang="ts">
  import { Download } from '@lucide/svelte';
  import { Button } from '$lib/components/ui/button';
  import { api, type ExportScope } from '$lib/api';
  import { today } from '$lib/dates';
  import { monthOf } from '$lib/entries';
  import { saveCsvFile } from '$lib/platform';

  let busy = $state<ExportScope | null>(null);
  let status = $state('');
  let error = $state('');

  function messageOf(value: unknown): string {
    if (value && typeof value === 'object' && 'message' in value) return String(value.message);
    return String(value);
  }

  async function exportEntries(scope: ExportScope) {
    busy = scope;
    status = '';
    error = '';
    const month = monthOf(today());
    const name = scope === 'month' ? `zaimu-${month}.csv` : 'zaimu-all.csv';
    try {
      const path = await saveCsvFile(name);
      if (!path) return;
      const rows = await api.exportCsv(scope, month, path);
      status = `Exported ${rows} ${rows === 1 ? 'entry' : 'entries'} to ${path}`;
    } catch (value) {
      error = messageOf(value);
    } finally {
      busy = null;
    }
  }
</script>

<section class="max-w-2xl space-y-6" data-testid="data-settings-section">
  <div>
    <h2 class="text-lg font-medium">Data</h2>
    <p class="mt-1 text-sm text-muted-foreground">
      Take your entries to a spreadsheet. The file has the date, type, envelope, category, amount, note,
      paid-from-savings and wish columns.
    </p>
  </div>

  <div class="flex flex-wrap gap-2">
    <Button
      data-testid="export-month"
      disabled={busy !== null}
      onclick={() => exportEntries('month')}
    >
      <Download />
      Export this month
    </Button>
    <Button
      variant="outline"
      data-testid="export-all"
      disabled={busy !== null}
      onclick={() => exportEntries('all')}
    >
      <Download />
      Export all entries
    </Button>
  </div>

  {#if status}
    <p class="text-sm text-muted-foreground" data-testid="export-status">{status}</p>
  {/if}
  {#if error}
    <p class="text-sm text-destructive" role="alert" data-testid="export-error">{error}</p>
  {/if}
</section>
