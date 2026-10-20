<script lang="ts">
  import { onDestroy, onMount, tick, untrack } from 'svelte';
  import * as Dialog from '$lib/components/ui/dialog';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { Textarea } from '$lib/components/ui/textarea';
  import { api, type Crop, type PreparedImage, type Wish, type WishInput } from '$lib/api';
  import { defaultCrop } from '$lib/crop';
  import { MAX_AMOUNT_CENTS, MAX_NOTE_LENGTH } from '$lib/entries';
  import { parseMoney } from '$lib/money';
  import { onFileDrop, pickImageFile } from '$lib/platform';
  import ImageCropper from '../../components/ImageCropper.svelte';

  let {
    open = $bindable(false),
    wish = null,
    onsaved,
  }: { open?: boolean; wish?: Wish | null; onsaved: () => void | Promise<void> } = $props();

  // The form is mounted once per open, so its fields start from the wish.
  const source = untrack(() => wish);
  let title = $state(source?.title ?? '');
  let priceText = $state(source ? (source.priceCents / 100).toFixed(2) : '');
  let url = $state(source?.url ?? '');
  let note = $state(source?.note ?? '');
  let error = $state('');
  let saving = $state(false);
  let titleInput = $state<HTMLInputElement | null>(null);

  // The image: a prepared copy waiting to be saved with the wish, or the kept
  // original when the wish already has one.
  let prepared = $state<PreparedImage | null>(null);
  let imageSrc = $state<string | null>(null);
  let crop = $state<Crop | null>(null);
  let savedCrop = $state<Crop | null>(null);
  let imageBusy = $state(false);
  // A wish added before its image failed to save, so a retry updates it.
  let createdId: number | null = null;
  let stopDrop: (() => void) | null = null;

  function dataUrl(base64: string): string {
    return `data:image/jpeg;base64,${base64}`;
  }

  function sameCrop(left: Crop, right: Crop): boolean {
    return left.x === right.x && left.y === right.y && left.size === right.size;
  }

  function showImage(image: PreparedImage) {
    prepared = image;
    imageSrc = dataUrl(image.data);
    crop = defaultCrop(image.width, image.height);
    savedCrop = null;
  }

  async function loadPath(path: string) {
    imageBusy = true;
    error = '';
    try {
      showImage(await api.prepareWishImageFile(path));
    } catch (value) {
      error = messageOf(value);
    } finally {
      imageBusy = false;
    }
  }

  async function chooseImage() {
    try {
      const path = await pickImageFile();
      if (path) await loadPath(path);
    } catch (value) {
      error = messageOf(value);
    }
  }

  async function pasteImage(event?: ClipboardEvent) {
    const file = [...(event?.clipboardData?.files ?? [])].find((item) => item.type.startsWith('image/'));
    imageBusy = true;
    error = '';
    try {
      if (file) {
        const bytes = new Uint8Array(await file.arrayBuffer());
        showImage(await api.prepareWishImage(Array.from(bytes)));
      } else {
        // WebKitGTK does not always put the image on the paste event, so read
        // the clipboard itself.
        showImage(await api.readClipboardImage());
      }
    } catch (value) {
      error = messageOf(value);
    } finally {
      imageBusy = false;
    }
  }

  function onPaste(event: ClipboardEvent) {
    const target = event.target as HTMLElement | null;
    const editing = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement;
    const file = [...(event.clipboardData?.files ?? [])].some((item) => item.type.startsWith('image/'));
    if (!file && editing) return;
    if (!file && !event.clipboardData) return;
    event.preventDefault();
    void pasteImage(event);
  }

  function firstImage(paths: string[]): string | undefined {
    return paths.find((path) => /\.(png|jpe?g|webp)$/i.test(path));
  }

  onMount(async () => {
    await tick();
    titleInput?.focus();

    if (source?.image) {
      imageBusy = true;
      try {
        const image = await api.readWishImage(source.id);
        imageSrc = dataUrl(image.original);
        crop = { x: image.cropX, y: image.cropY, size: image.cropSize };
        savedCrop = { ...crop };
      } catch (value) {
        error = messageOf(value);
      } finally {
        imageBusy = false;
      }
    }

    stopDrop = await onFileDrop((paths) => {
      const path = firstImage(paths);
      if (path) void loadPath(path);
    });
  });

  onDestroy(() => stopDrop?.());

  function messageOf(value: unknown): string {
    if (value && typeof value === 'object' && 'message' in value) return String(value.message);
    return String(value);
  }

  function localError(): string {
    if (title.trim() === '') return 'Give the wish a title';
    if (priceText.trim() === '' || parseMoney(priceText) === null) return 'Enter a price, such as 1,200.00';
    const cents = parseMoney(priceText)!;
    if (cents <= 0) return 'The price must be above R0.00';
    if (cents > MAX_AMOUNT_CENTS) return 'The price cannot be above R10,000,000.00';
    if (note.length > MAX_NOTE_LENGTH) return `The note cannot be longer than ${MAX_NOTE_LENGTH} characters`;
    const link = url.trim();
    if (link !== '' && !link.startsWith('http://') && !link.startsWith('https://')) {
      return 'The link must start with http:// or https://';
    }
    return '';
  }

  async function save() {
    const problem = localError();
    if (problem) {
      error = problem;
      return;
    }
    const input: WishInput = {
      title: title.trim(),
      priceCents: parseMoney(priceText)!,
      url: url.trim(),
      note,
    };
    saving = true;
    error = '';
    try {
      let id: number;
      if (source) {
        id = source.id;
        await api.updateWish(id, input);
      } else if (createdId !== null) {
        // The wish was added before an image failed to save, so retry the
        // update rather than adding a second one.
        id = createdId;
        await api.updateWish(id, input);
      } else {
        id = await api.addWish(input);
        createdId = id;
      }

      if (prepared && crop) {
        await api.setWishImage(id, prepared.data, crop);
      } else if (source?.image && crop && savedCrop && !sameCrop(savedCrop, crop)) {
        await api.updateWishCrop(id, crop);
      }
      await onsaved();
      open = false;
    } catch (value) {
      error = messageOf(value);
    } finally {
      saving = false;
    }
  }

  function onSubmit(event: SubmitEvent) {
    event.preventDefault();
    void save();
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Content class="sm:max-w-lg" data-testid="wish-form">
    <Dialog.Header>
      <Dialog.Title>{source ? 'Edit wish' : 'Add wish'}</Dialog.Title>
      <Dialog.Description>What are you saving for?</Dialog.Description>
    </Dialog.Header>

    <form class="space-y-4" onsubmit={onSubmit}>
      <div class="space-y-1.5">
        <Label for="wish-title">Title</Label>
        <Input id="wish-title" data-testid="wish-title" bind:value={title} bind:ref={titleInput} autocomplete="off" />
      </div>

      <div class="space-y-1.5">
        <Label for="wish-price">Price</Label>
        <Input
          id="wish-price"
          data-testid="wish-price"
          bind:value={priceText}
          inputmode="decimal"
          placeholder="R0.00"
          autocomplete="off"
        />
      </div>

      <div class="space-y-1.5">
        <Label for="wish-link">Link</Label>
        <Input
          id="wish-link"
          data-testid="wish-link"
          bind:value={url}
          inputmode="url"
          placeholder="https://"
          autocomplete="off"
        />
      </div>

      <div class="space-y-2">
        <div class="flex items-center justify-between">
          <Label>Image</Label>
          <div class="flex gap-2">
            <Button type="button" variant="outline" size="sm" data-testid="wish-choose-image" onclick={chooseImage}>
              Choose file
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              data-testid="wish-paste-image"
              disabled={imageBusy}
              onclick={() => void pasteImage()}
            >
              Paste
            </Button>
          </div>
        </div>

        {#if imageBusy}
          <p class="py-6 text-center text-sm text-muted-foreground" data-testid="wish-image-loading">Reading the image…</p>
        {:else if imageSrc && crop}
          <ImageCropper src={imageSrc} {crop} onchange={(next) => (crop = next)} />
          <p class="text-xs text-muted-foreground">Drag the square to reframe it, or use the slider to zoom.</p>
        {:else}
          <div
            class="grid place-items-center rounded-xl border border-dashed border-border px-4 py-8 text-center text-sm text-muted-foreground"
            data-testid="wish-image-empty"
          >
            Drop a PNG, JPEG or WebP here, paste one, or choose a file.
          </div>
        {/if}
      </div>

      <div class="space-y-1.5">
        <div class="flex items-center justify-between">
          <Label for="wish-note">Note</Label>
          <span class="text-xs text-muted-foreground" data-testid="wish-note-counter">{note.length}/{MAX_NOTE_LENGTH}</span>
        </div>
        <Textarea id="wish-note" data-testid="wish-note" bind:value={note} maxlength={MAX_NOTE_LENGTH} rows={3} />
      </div>

      {#if error}
        <p class="text-sm text-destructive" role="alert" data-testid="wish-error">{error}</p>
      {/if}

      <Dialog.Footer>
        <Button type="button" variant="outline" data-testid="wish-cancel" onclick={() => (open = false)}>Cancel</Button>
        <Button type="submit" data-testid="wish-save" disabled={saving}>Save</Button>
      </Dialog.Footer>
    </form>
  </Dialog.Content>
</Dialog.Root>

<svelte:window onpaste={onPaste} />
