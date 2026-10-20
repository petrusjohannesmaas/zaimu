<script lang="ts">
  import { X } from '@lucide/svelte';
  import * as Dialog from '$lib/components/ui/dialog';
  import { Button } from '$lib/components/ui/button';

  let { open = $bindable(false), src, alt = 'Image' }: { open?: boolean; src: string; alt?: string } = $props();
</script>

<Dialog.Root bind:open>
  <Dialog.Content
    class="h-screen w-screen max-w-none rounded-none border-0 bg-black/90 p-0 ring-0 sm:max-w-none"
    data-testid="image-preview"
  >
    <Dialog.Title class="sr-only">{alt}</Dialog.Title>
    <div class="relative grid h-full place-items-center p-8">
      <img {src} {alt} class="max-h-full max-w-full object-contain" data-testid="image-preview-img" />
      <Button
        variant="outline"
        size="icon"
        class="absolute top-6 right-6"
        aria-label="Close the image"
        data-testid="image-preview-close"
        onclick={() => (open = false)}
      >
        <X />
      </Button>
    </div>
  </Dialog.Content>
</Dialog.Root>
