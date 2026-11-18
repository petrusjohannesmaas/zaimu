<script lang="ts">
  import * as Dialog from '$lib/components/ui/dialog';
  import { Button } from '$lib/components/ui/button';
  import type { RebalancePreview } from '$lib/api';
  import { formatMoney } from '$lib/money';

  let {
    open = $bindable(false),
    preview,
    onconfirm,
  }: { open?: boolean; preview: RebalancePreview; onconfirm: () => void } = $props();
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="sm:max-w-md" data-testid="rebalance-dialog">
    <Dialog.Header>
      <Dialog.Title>Rebalance savings</Dialog.Title>
      <Dialog.Description>This splits both pots 40/60 again.</Dialog.Description>
    </Dialog.Header>

    <div class="grid grid-cols-2 gap-3 text-sm">
      <div class="rounded-lg bg-muted px-3 py-2">
        <p class="text-xs text-muted-foreground">Before</p>
        <p class="mt-1 font-medium" data-testid="rebalance-before">
          {formatMoney(preview.before.generalCents)} · {formatMoney(preview.before.wishFundCents)}
        </p>
      </div>
      <div class="rounded-lg bg-muted px-3 py-2">
        <p class="text-xs text-muted-foreground">After</p>
        <p class="mt-1 font-medium" data-testid="rebalance-after">
          {formatMoney(preview.after.generalCents)} · {formatMoney(preview.after.wishFundCents)}
        </p>
      </div>
    </div>

    {#if preview.wishes.length > 0}
      <ul class="space-y-1 text-sm" data-testid="rebalance-wishes">
        {#each preview.wishes as wish (wish.id)}
          <li class="flex items-center justify-between gap-3" data-testid="rebalance-wish">
            <span class="truncate">{wish.title}</span>
            <span class="shrink-0 text-muted-foreground">
              {formatMoney(wish.beforeCents)} → {formatMoney(wish.afterCents)}
            </span>
          </li>
        {/each}
      </ul>
    {/if}

    <Dialog.Footer>
      <Button type="button" variant="outline" data-testid="rebalance-cancel" onclick={() => (open = false)}>Cancel</Button>
      <Button
        type="button"
        data-testid="rebalance-confirm"
        onclick={() => {
          onconfirm();
          open = false;
        }}
      >
        Rebalance
      </Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
