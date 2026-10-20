<script lang="ts">
  import { onMount } from 'svelte';
  import { ImagePlus } from '@lucide/svelte';
  import { Button } from '$lib/components/ui/button';
  import { Input } from '$lib/components/ui/input';
  import { Label } from '$lib/components/ui/label';
  import { api, type Crop, type PreparedImage } from '$lib/api';
  import { defaultCrop } from '$lib/crop';
  import { pickImageFile } from '$lib/platform';
  import { settings } from '$lib/settings.svelte';
  import ImageCropper from '../../components/ImageCropper.svelte';

  let name = $state(settings.profile.name);
  let subtitle = $state(settings.profile.subtitle);
  let prepared = $state<PreparedImage | null>(null);
  let crop = $state<Crop | null>(null);
  let imageSrc = $state<string | null>(null);
  let photoSrc = $state<string | null>(null);
  let error = $state('');
  let saved = $state(false);
  let saving = $state(false);
  let busy = $state(false);

  function dataUrl(base64: string): string {
    return `data:image/jpeg;base64,${base64}`;
  }

  function messageOf(value: unknown): string {
    if (value && typeof value === 'object' && 'message' in value) return String(value.message);
    return String(value);
  }

  async function loadPhoto() {
    if (!settings.profile.photo) {
      photoSrc = null;
      return;
    }
    try {
      photoSrc = dataUrl(await api.readProfileThumb());
    } catch {
      photoSrc = null;
    }
  }

  onMount(loadPhoto);

  async function choosePhoto() {
    busy = true;
    error = '';
    saved = false;
    try {
      const path = await pickImageFile();
      if (!path) return;
      const image = await api.prepareProfileImageFile(path);
      prepared = image;
      imageSrc = dataUrl(image.data);
      crop = defaultCrop(image.width, image.height);
    } catch (value) {
      error = messageOf(value);
    } finally {
      busy = false;
    }
  }

  async function save(event: SubmitEvent) {
    event.preventDefault();
    saving = true;
    error = '';
    saved = false;
    try {
      let photo = settings.profile.photo;
      if (prepared && crop) {
        await api.setProfileImage(prepared.data, crop);
        photo = true;
      }
      await settings.setProfile({ name: name.trim(), subtitle: subtitle.trim(), photo });
      prepared = null;
      imageSrc = null;
      crop = null;
      await loadPhoto();
      saved = true;
    } catch (value) {
      error = messageOf(value);
    } finally {
      saving = false;
    }
  }
</script>

<section class="max-w-2xl space-y-6" data-testid="profile-settings-section">
  <div>
    <h2 class="text-lg font-medium">Profile</h2>
    <p class="mt-1 text-sm text-muted-foreground">The name and picture in the overview header.</p>
  </div>

  <form class="space-y-5" data-testid="profile-settings" onsubmit={save}>
    <div class="space-y-1.5">
      <Label for="profile-name">Name</Label>
      <Input
        id="profile-name"
        data-testid="profile-name"
        bind:value={name}
        autocomplete="off"
        placeholder="Your name"
      />
    </div>

    <div class="space-y-1.5">
      <Label for="profile-subtitle">Subtitle</Label>
      <Input
        id="profile-subtitle"
        data-testid="profile-subtitle"
        bind:value={subtitle}
        autocomplete="off"
        placeholder="Optional, such as Money diary"
      />
    </div>

    <div class="space-y-2">
      <Label>Photo</Label>
      {#if imageSrc && crop}
        <ImageCropper src={imageSrc} {crop} onchange={(next) => (crop = next)} />
        <p class="text-xs text-muted-foreground">Drag the square to reframe it, or use the slider to zoom.</p>
      {:else if photoSrc}
        <img
          src={photoSrc}
          alt="Your profile"
          class="size-20 rounded-full object-cover"
          data-testid="profile-photo-preview"
        />
      {:else}
        <div
          class="grid size-20 place-items-center rounded-full border border-dashed border-border text-muted-foreground"
          data-testid="profile-photo-empty"
        >
          <ImagePlus class="size-6" />
        </div>
      {/if}
      <div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          data-testid="profile-choose-photo"
          disabled={busy}
          onclick={choosePhoto}
        >
          {photoSrc || prepared ? 'Change photo' : 'Choose photo'}
        </Button>
      </div>
    </div>

    {#if error}
      <p class="text-sm text-destructive" role="alert" data-testid="profile-error">{error}</p>
    {/if}

    <div class="flex items-center gap-3">
      <Button type="submit" data-testid="profile-save" disabled={saving}>Save</Button>
      {#if saved}
        <span class="text-sm text-muted-foreground" data-testid="profile-saved">Saved</span>
      {/if}
    </div>
  </form>
</section>
