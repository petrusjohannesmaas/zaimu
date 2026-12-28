<script lang="ts">
  import { ChevronDown } from '@lucide/svelte';
  import type { HTMLSelectAttributes } from 'svelte/elements';
  import { cn } from '$lib/utils';

  // A native <select> that looks like the shadcn-svelte Input. `class` goes on
  // the box around it, so it takes layout classes such as a width or a column
  // span. Everything else goes on the <select>.
  let { value = $bindable(), class: className, children, ...rest }: HTMLSelectAttributes = $props();
</script>

<!-- `appearance-none` is what keeps the text whole. With the native look on,
     WebKitGTK adds the GTK theme's own padding inside the box, and the text
     is cut off at this height. It also removes the arrow, so we draw one. -->
<span class={cn('relative block w-full min-w-0 has-[select:disabled]:opacity-50', className)}>
  <select
    class="dark:bg-input/30 border-input focus-visible:border-ring focus-visible:ring-ring/50 disabled:bg-input/50 dark:disabled:bg-input/80 block h-8 w-full min-w-0 appearance-none truncate rounded-lg border bg-transparent py-0 pr-8 pl-2.5 text-base transition-colors outline-none focus-visible:ring-3 disabled:pointer-events-none disabled:cursor-not-allowed md:text-sm"
    {...rest}
    bind:value
  >
    {@render children?.()}
  </select>
  <ChevronDown class="text-muted-foreground pointer-events-none absolute top-1/2 right-2.5 size-4 -translate-y-1/2" aria-hidden="true" />
</span>
