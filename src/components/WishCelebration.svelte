<script lang="ts">
  import { Star } from '@lucide/svelte';
  import { Button } from '$lib/components/ui/button';
  import { api, type Wish } from '$lib/api';
  import { openUrl } from '$lib/platform';
  import Overlay from './Overlay.svelte';

  let { wish, onclose }: { wish: Wish; onclose: () => void } = $props();

  let photo = $state<string | null>(null);
  let open = $state(true);

  $effect(() => {
    if (!wish.image) {
      photo = null;
      return;
    }
    let cancelled = false;
    api
      .readWishImage(wish.id)
      .then((image) => {
        if (!cancelled) photo = `data:image/jpeg;base64,${image.original}`;
      })
      .catch(() => {
        if (!cancelled) photo = null;
      });
    return () => {
      cancelled = true;
    };
  });

  async function openLink() {
    await openUrl(wish.url);
  }
</script>

<Overlay bind:open title="Go buy it" {onclose}>
  <div class="flex flex-col items-center gap-6" data-testid="wish-celebration">
    {#if photo}
      <img src={photo} alt="" class="h-56 w-56 rounded-2xl object-cover" data-testid="wish-celebration-photo" />
    {:else}
      <span class="grid size-24 place-items-center rounded-full bg-white/10">
        <Star size={48} strokeWidth={1.5} aria-hidden="true" />
      </span>
    {/if}
    <p class="max-w-xl text-2xl font-medium" data-testid="wish-celebration-text">
      You've saved for the {wish.title}. Go buy it!
    </p>
    <div class="flex flex-wrap justify-center gap-3">
      {#if wish.url}
        <Button data-testid="wish-celebration-open-link" onclick={openLink}>Open link</Button>
      {/if}
      <Button variant="outline" data-testid="wish-celebration-close" onclick={() => (open = false)}>Close</Button>
    </div>
  </div>
</Overlay>
