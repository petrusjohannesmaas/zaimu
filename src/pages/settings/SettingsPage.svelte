<script lang="ts">
  import { untrack } from 'svelte';
  import { appInfo } from '$lib/app-info';
  import { InfoSection, SettingsShell } from '$lib/components/shell';
  import type { SettingsSection } from '$lib/pages';
  import { openUrl } from '$lib/platform';
  import Appearance from './Appearance.svelte';
  import Categories from './Categories.svelte';
  import Data from './Data.svelte';
  import Profile from './Profile.svelte';

  let { section: initialSection = 'appearance' }: { section?: SettingsSection } = $props();
  let section = $state<SettingsSection>(untrack(() => initialSection));
</script>

<SettingsShell uniqueLabel="Categories" bind:section>
  {#snippet appearance()}<Appearance />{/snippet}
  {#snippet unique()}<Categories />{/snippet}
  {#snippet info()}
    <InfoSection
      logo={appInfo.logo}
      appName={appInfo.name}
      description={appInfo.description}
      attribution={appInfo.attribution}
      onopenlink={(url) => void openUrl(url)}
    >
      <p>
        Zaimu follows the Kakeibo method. Every entry goes into Need, Want, Saving or Surprise. Savings fill two
        pots, and one pot funds up to three wishes.
      </p>
      <p class="text-muted-foreground">
        Made by Petrus Maas. Everything stays on this computer: there is no account, no sync and no network access.
      </p>
    </InfoSection>
  {/snippet}
  {#snippet profile()}<Profile />{/snippet}
  {#snippet data()}<Data />{/snippet}
</SettingsShell>
