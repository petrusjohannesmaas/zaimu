<script lang="ts">
  import type { Snippet } from 'svelte';
  import * as Dialog from '$lib/components/ui/dialog';

  let {
    open = $bindable(false),
    title,
    children,
    onclose,
  }: { open?: boolean; title: string; children?: Snippet; onclose?: () => void } = $props();
</script>

<Dialog.Root bind:open onOpenChange={(value) => { if (!value) onclose?.(); }}>
  <Dialog.Content
    class="h-screen w-screen max-w-none rounded-none p-0 ring-0 sm:max-w-none"
    data-testid="overlay"
  >
    <Dialog.Title class="sr-only">{title}</Dialog.Title>
    <div class="flex h-full flex-col items-center justify-center gap-6 overflow-y-auto p-10 text-center">
      {@render children?.()}
    </div>
  </Dialog.Content>
</Dialog.Root>
