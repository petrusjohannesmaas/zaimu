<script lang="ts">
  import { GripVertical, Image as ImageIcon, Trash2 } from '@lucide/svelte';
  import { Button } from '$lib/components/ui/button';
  import type { Wish } from '$lib/api';
  import { formatMoney } from '$lib/money';
  import { openUrl } from '$lib/platform';

  let {
    wish,
    position,
    dragging = false,
    ondragstart,
    onedit,
    ondelete,
    onerror,
  }: {
    wish: Wish;
    position: number;
    dragging?: boolean;
    ondragstart: (event: PointerEvent, wish: Wish) => void;
    onedit: (wish: Wish) => void;
    ondelete: (wish: Wish) => void;
    onerror: (message: string) => void;
  } = $props();

  const percent = $derived(Math.min(100, Math.round((wish.allocatedCents / wish.priceCents) * 100)));
  const daysLabel = $derived(`On the list ${wish.daysOnList} ${wish.daysOnList === 1 ? 'day' : 'days'}`);

  async function openLink() {
    try {
      await openUrl(wish.url);
    } catch (value) {
      onerror(value && typeof value === 'object' && 'message' in value ? String(value.message) : String(value));
    }
  }
</script>

<article
  class="flex gap-4 rounded-2xl border border-border bg-card p-4 {dragging ? 'opacity-60' : ''}"
  data-wish-id={wish.id}
  data-testid="wish-card"
>
  <div class="grid h-24 w-24 shrink-0 place-items-center overflow-hidden rounded-xl bg-muted text-muted-foreground">
    <ImageIcon size={28} strokeWidth={1.5} aria-hidden="true" />
    <span class="sr-only">No image yet</span>
  </div>

  <div class="min-w-0 flex-1">
    <div class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <p class="text-xs text-muted-foreground">Wish {position}</p>
        <h2 class="truncate text-lg font-medium" data-testid="wish-title">{wish.title}</h2>
      </div>
      <div class="flex shrink-0 items-center gap-1">
        {#if wish.url}
          <Button variant="outline" size="sm" data-testid="wish-open-link" onclick={openLink}>Open link</Button>
        {/if}
        <Button variant="ghost" size="sm" data-testid="wish-edit" aria-label="Edit {wish.title}" onclick={() => onedit(wish)}>
          Edit
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          data-testid="wish-delete"
          aria-label="Delete {wish.title}"
          onclick={() => ondelete(wish)}
        >
          <Trash2 />
        </Button>
        <button
          type="button"
          class="cursor-grab rounded p-1 text-muted-foreground focus-visible:outline-ring {dragging
            ? 'cursor-grabbing'
            : ''}"
          aria-label="Reorder {wish.title}"
          data-testid="wish-drag"
          onpointerdown={(event) => ondragstart(event, wish)}
        >
          <GripVertical size={16} />
        </button>
      </div>
    </div>

    <p class="mt-1 text-sm text-muted-foreground">
      {formatMoney(wish.priceCents)}
      <span class="mx-1">·</span>
      <span data-testid="wish-allocated">{formatMoney(wish.allocatedCents)}</span> saved
    </p>

    <div class="mt-2 h-2 overflow-hidden rounded-full bg-muted" role="presentation">
      <div class="h-full rounded-full bg-[var(--accent-bg)] transition-[width]" style:width="{percent}%"></div>
    </div>

    <p class="mt-1.5 text-xs text-muted-foreground" data-testid="wish-days">{daysLabel}</p>
  </div>
</article>
