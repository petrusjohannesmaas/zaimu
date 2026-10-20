<script lang="ts">
  import { BookOpen } from '@lucide/svelte';
  import * as Dialog from '$lib/components/ui/dialog';
  import { Button } from '$lib/components/ui/button';
  import { Card } from '$lib/components/ui/card';
  import { Textarea } from '$lib/components/ui/textarea';
  import { api, type Reflection } from '$lib/api';
  import { today } from '$lib/dates';
  import { addMonths, monthName, monthOf } from '$lib/entries';

  let { month, currentDay = today() }: { month: string; currentDay?: string } = $props();

  const PROMPTS = 'What did I save?\n\nWhat surprised me?\n\nWhat will I change?';

  const currentMonth = $derived(monthOf(currentDay));
  const dayOfMonth = $derived(Number(currentDay.slice(8, 10)));

  // On the current month the card asks about the month before. A past month
  // shows and edits its own reflection.
  const asking = $derived(month === currentMonth);
  const target = $derived(asking ? addMonths(month, -1) : month);
  const inWindow = $derived(month < currentMonth || (asking && dayOfMonth <= 7));

  let reflection = $state<Reflection | null>(null);
  let loaded = $state(false);
  let token = 0;
  let formOpen = $state(false);
  let text = $state('');
  let error = $state('');
  let saving = $state(false);

  const visible = $derived(loaded && inWindow && (!asking || reflection === null));

  function messageOf(value: unknown): string {
    if (value && typeof value === 'object' && 'message' in value) return String(value.message);
    return String(value);
  }

  async function load(forMonth: string) {
    const current = ++token;
    try {
      const next = await api.getReflection(forMonth);
      if (current !== token) return;
      reflection = next;
      error = '';
    } catch (value) {
      if (current !== token) return;
      reflection = null;
      error = messageOf(value);
    } finally {
      if (current === token) loaded = true;
    }
  }

  $effect(() => {
    // Reload when the shown month changes, even when it still targets the same
    // reflection: October and September both look at September's text.
    void month;
    const wanted = target;
    void load(wanted);
  });

  function openForm() {
    text = reflection?.text ?? '';
    error = '';
    formOpen = true;
  }

  async function save() {
    saving = true;
    error = '';
    try {
      await api.saveReflection(target, text);
      await load(target);
      formOpen = false;
    } catch (value) {
      error = messageOf(value);
    } finally {
      saving = false;
    }
  }
</script>

{#if visible}
  <Card class="mt-6 flex items-start justify-between gap-4 p-5" data-testid="reflection-card">
    <div class="flex min-w-0 gap-3">
      <BookOpen class="mt-0.5 size-5 shrink-0 text-[var(--accent-text)]" />
      <div>
        <h2 class="text-lg font-medium" data-testid="reflection-heading">
          {asking ? `How did ${monthName(target)} go?` : `${monthName(target)} reflection`}
        </h2>
        {#if reflection}
          <p class="mt-2 whitespace-pre-line text-sm text-muted-foreground" data-testid="reflection-card-text">
            {reflection.text}
          </p>
        {:else}
          <p class="mt-2 text-sm text-muted-foreground">
            A few lines about what you saved, what surprised you and what you will change.
          </p>
        {/if}
        {#if error}
          <p class="mt-2 text-sm text-destructive" role="alert" data-testid="reflection-card-error">{error}</p>
        {/if}
      </div>
    </div>
    <Button variant="outline" data-testid="reflection-open" onclick={openForm}>
      {reflection ? 'Edit' : 'Write'}
    </Button>
  </Card>
{/if}

<Dialog.Root bind:open={formOpen}>
  <Dialog.Content class="sm:max-w-lg" data-testid="reflection-form">
    <Dialog.Header>
      <Dialog.Title>{monthName(target)} reflection</Dialog.Title>
      <Dialog.Description>A few honest lines are enough.</Dialog.Description>
    </Dialog.Header>

    <Textarea
      data-testid="reflection-input"
      bind:value={text}
      placeholder={PROMPTS}
      rows={8}
      aria-label="Reflection"
    />

    {#if error}
      <p class="text-sm text-destructive" role="alert" data-testid="reflection-error">{error}</p>
    {/if}

    <Dialog.Footer>
      <Button variant="outline" data-testid="reflection-cancel" onclick={() => (formOpen = false)}>Cancel</Button>
      <Button data-testid="reflection-save" disabled={saving} onclick={save}>Save</Button>
    </Dialog.Footer>
  </Dialog.Content>
</Dialog.Root>
