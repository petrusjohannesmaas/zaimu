<script lang="ts">
  import { GripVertical, Plus, Trash2 } from '@lucide/svelte';
  import { Button } from '$lib/components/ui/button';
  import { api, type Category, type CategoryKind } from '$lib/api';
  import { categoriesStore } from '$lib/categories.svelte';
  import { ENVELOPES } from '$lib/entries';
  import CategoryForm from '../../components/CategoryForm.svelte';
  import ConfirmDialog from '../../components/ConfirmDialog.svelte';
  import Icon from '../../components/Icon.svelte';

  let items = $state<Category[]>([]);
  let error = $state('');
  let formOpen = $state(false);
  let editing = $state<Category | null>(null);
  let confirming = $state<Category | null>(null);
  let confirmOpen = $state(false);
  let drag = $state<{ id: number; kind: CategoryKind } | null>(null);

  const spending = $derived(items.filter((item) => item.kind === 'spending'));
  const income = $derived(items.filter((item) => item.kind === 'income'));

  function messageOf(value: unknown): string {
    if (value && typeof value === 'object' && 'message' in value) return String(value.message);
    return String(value);
  }

  async function load() {
    try {
      items = await api.listCategories();
      error = '';
    } catch (value) {
      error = messageOf(value);
    }
  }

  $effect(() => {
    void categoriesStore.version;
    void load();
  });

  function envelopeName(category: Category): string {
    return ENVELOPES.find((item) => item.id === category.defaultEnvelope)?.name ?? 'Income';
  }

  function openAdd() {
    editing = null;
    formOpen = true;
  }

  function openEdit(category: Category) {
    editing = category;
    formOpen = true;
  }

  async function toggleArchive(category: Category) {
    try {
      await api.archiveCategory(category.id, !category.archived);
      categoriesStore.changed();
    } catch (value) {
      error = messageOf(value);
    }
  }

  async function remove() {
    if (!confirming) return;
    try {
      await api.deleteCategory(confirming.id);
      categoriesStore.changed();
    } catch (value) {
      error = messageOf(value);
    } finally {
      confirming = null;
    }
  }

  // Dragging a handle moves the category to the row under the pointer. The
  // order is saved for that kind when the pointer lifts.
  function startDrag(event: PointerEvent, category: Category) {
    drag = { id: category.id, kind: category.kind };
    (event.currentTarget as HTMLElement).setPointerCapture?.(event.pointerId);
  }

  function moveDrag(event: PointerEvent) {
    if (!drag) return;
    const over = (document.elementFromPoint(event.clientX, event.clientY) as HTMLElement | null)?.closest<HTMLElement>(
      '[data-category-id]',
    );
    const targetId = Number(over?.dataset.categoryId);
    if (!targetId || targetId === drag.id) return;
    const target = items.find((item) => item.id === targetId);
    if (!target || target.kind !== drag.kind) return;
    const from = items.findIndex((item) => item.id === drag.id);
    const to = items.findIndex((item) => item.id === targetId);
    if (from < 0 || to < 0) return;
    const next = [...items];
    const [moved] = next.splice(from, 1);
    next.splice(to, 0, moved);
    items = next;
  }

  async function endDrag() {
    if (!drag) return;
    const kind = drag.kind;
    drag = null;
    const ids = items.filter((item) => item.kind === kind).map((item) => item.id);
    try {
      await api.reorderCategories(kind, ids);
      categoriesStore.changed();
    } catch (value) {
      error = messageOf(value);
    }
  }
</script>

<svelte:window onpointermove={moveDrag} onpointerup={endDrag} />

<section class="space-y-8" data-testid="categories-page">
  <div class="flex items-start justify-between gap-4">
    <div>
      <h2 class="text-lg font-medium">Categories</h2>
      <p class="mt-1 text-sm text-muted-foreground">Rename a category and its past entries follow. Archiving hides it from the entry form.</p>
    </div>
    <Button data-testid="add-category" onclick={openAdd}>
      <Plus />
      Add category
    </Button>
  </div>

  {#if error}
    <p class="text-sm text-destructive" role="alert" data-testid="categories-error">{error}</p>
  {/if}

  {#each [{ label: 'Spending', list: spending }, { label: 'Income', list: income }] as group (group.label)}
    <div>
      <h3 class="text-xs font-medium tracking-wide text-muted-foreground uppercase">{group.label}</h3>
      <ul class="mt-2 divide-y divide-border rounded-xl border border-border">
        {#each group.list as category (category.id)}
          <li
            class="flex items-center gap-2 px-3 py-2 {category.archived ? 'opacity-60' : ''}"
            data-category-id={category.id}
            data-category-kind={category.kind}
            data-icon={category.icon}
          >
            <button
              type="button"
              class="cursor-grab rounded p-1 text-muted-foreground focus-visible:outline-ring {drag?.id === category.id
                ? 'cursor-grabbing'
                : ''}"
              aria-label="Reorder {category.name}"
              data-testid="category-drag"
              onpointerdown={(event) => startDrag(event, category)}
            >
              <GripVertical size={16} />
            </button>
            <Icon name={category.icon} size={18} />
            <div class="min-w-0 flex-1">
              <p class="truncate text-sm font-medium">
                {category.name}
                {#if category.archived}
                  <span class="ml-2 text-xs text-muted-foreground">Archived</span>
                {/if}
              </p>
              <p class="text-xs text-muted-foreground">{envelopeName(category)}</p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              data-testid="category-edit"
              aria-label="Edit {category.name}"
              onclick={() => openEdit(category)}
            >
              Edit
            </Button>
            <Button
              variant="ghost"
              size="sm"
              class="w-24"
              data-testid="category-archive"
              aria-label={category.archived ? `Bring back ${category.name}` : `Archive ${category.name}`}
              onclick={() => toggleArchive(category)}
            >
              {category.archived ? 'Bring back' : 'Archive'}
            </Button>
            {#if category.entryCount === 0}
              <Button
                variant="ghost"
                size="icon-sm"
                data-testid="category-delete"
                aria-label="Delete {category.name}"
                onclick={() => {
                  confirming = category;
                  confirmOpen = true;
                }}
              >
                <Trash2 />
              </Button>
            {:else}
              <!-- Keeps Edit and Archive in line with the rows that can be deleted. -->
              <span class="size-7 shrink-0" aria-hidden="true"></span>
            {/if}
          </li>
        {/each}
      </ul>
    </div>
  {/each}
</section>

{#if formOpen}
  <CategoryForm bind:open={formOpen} category={editing} />
{/if}

<ConfirmDialog
  bind:open={confirmOpen}
  title="Delete this category?"
  message="It can only be deleted when no entry uses it. This cannot be undone."
  confirmLabel="Delete"
  onconfirm={remove}
/>
