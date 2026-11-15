<script lang="ts">
  import { Button } from '$lib/components/ui/button';
  import * as Dialog from '$lib/components/ui/dialog';

  let { open = $bindable(false) }: { open?: boolean } = $props();
</script>

<Dialog.Root bind:open>
  <Dialog.Content data-testid="about-dialog">
    <Dialog.Header>
      <div class="flex items-center gap-3">
        <img src="/app-icon.png" alt="" class="h-10 w-10 rounded-xl" />
        <div>
          <Dialog.Title>About Zaimu</Dialog.Title>
          <Dialog.Description>Your personal money diary</Dialog.Description>
        </div>
      </div>
    </Dialog.Header>

    <div class="space-y-3">
      <p>
        Zaimu follows the Kakeibo method. Every entry goes into Need, Want, Saving or Surprise. Savings fill two
        pots, and one pot funds up to three wishes.
      </p>
      <p class="text-muted-foreground">
        Made by Petrus Maas. Everything stays on this computer: there is no account, no sync and no network access.
      </p>
    </div>

    <Dialog.Footer>
      <Button variant="outline" data-testid="about-close" onclick={() => (open = false)}>Close</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
