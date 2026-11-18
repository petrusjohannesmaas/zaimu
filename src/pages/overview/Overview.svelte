<script lang="ts">
  import { ChevronLeft, ChevronRight, Flame, Plus } from '@lucide/svelte';
  import { api, type Entry, type MonthSummary, type Pots, type StreakSummary, type TithingSummary, type Wish } from '$lib/api';
  import { Button } from '$lib/components/ui/button';
  import { today } from '$lib/dates';
  import { addMonths, isCurrentMonth, monthName, monthOf } from '$lib/entries';
  import { entriesStore } from '$lib/entries.svelte';
  import { carouselSlides, recentEntries } from '$lib/overview';
  import type { Page, SettingsSection } from '$lib/pages';
  import { HeaderButton, HomeHeader } from '$lib/components/shell';
  import { settings } from '$lib/settings.svelte';
  import Carousel from './Carousel.svelte';
  import EnvelopeDonut from './EnvelopeDonut.svelte';
  import RecentEntries from './RecentEntries.svelte';
  import ReflectionCard from './ReflectionCard.svelte';
  import SpendingChart from './SpendingChart.svelte';
  import StreakCalendar from './StreakCalendar.svelte';
  import TithingBlock from './TithingBlock.svelte';

  let { onnavigate, onopensettings = () => {}, onaddentry = () => {}, visit = 0 }: {
    onnavigate: (page: Page) => void;
    onaddentry?: () => void;
    onopensettings?: (section: SettingsSection) => void;
    visit?: number;
  } = $props();

  let month = $state(monthOf(today()));
  let summary = $state<MonthSummary | null>(null);
  let tithing = $state<TithingSummary | null>(null);
  let streak = $state<StreakSummary | null>(null);
  let savings = $state<Pots>({ generalCents: 0, wishFundCents: 0 });
  let entries = $state<Entry[]>([]);
  let wishes = $state<Wish[]>([]);
  let topWishPhoto = $state<string | null>(null);
  let profilePhoto = $state<string | null>(null);
  let error = $state('');
  let streakOpen = $state(false);
  let loadToken = 0;

  const topWish = $derived(wishes[0] ?? null);
  const slides = $derived(summary ? carouselSlides(summary, savings, topWish, topWishPhoto) : []);
  const recent = $derived(recentEntries(entries));
  const profile = $derived(settings.profile);

  function toggleTheme() {
    void settings.setTheme(settings.resolvedTheme === 'dark' ? 'light' : 'dark');
  }

  function messageOf(value: unknown): string {
    if (value && typeof value === 'object' && 'message' in value) return String(value.message);
    return String(value);
  }

  async function load(forMonth: string) {
    const token = ++loadToken;
    error = '';
    try {
      const [nextSummary, nextTithing, nextStreak, nextSavings, nextEntries, nextWishes] = await Promise.all([
        api.monthSummary(forMonth),
        api.tithingSummary(),
        api.streakSummary(forMonth),
        api.savingsSummary(),
        api.listEntries(forMonth),
        api.listWishes(),
      ]);
      if (token !== loadToken) return;
      summary = nextSummary;
      tithing = nextTithing;
      streak = nextStreak;
      savings = nextSavings;
      entries = nextEntries;
      wishes = nextWishes;
    } catch (value) {
      if (token !== loadToken) return;
      summary = null;
      tithing = null;
      streak = null;
      savings = { generalCents: 0, wishFundCents: 0 };
      entries = [];
      wishes = [];
      error = messageOf(value);
    }
  }

  // The Top wish slide uses wish 1's thumbnail when it has one.
  $effect(() => {
    const first = wishes[0];
    if (!first?.image) {
      topWishPhoto = null;
      return;
    }
    let cancelled = false;
    api
      .readWishThumb(first.id)
      .then((data) => {
        if (!cancelled) topWishPhoto = `data:image/jpeg;base64,${data}`;
      })
      .catch(() => {
        if (!cancelled) topWishPhoto = null;
      });
    return () => {
      cancelled = true;
    };
  });

  // The profile picture is kept beside the wish images and read as a thumbnail.
  $effect(() => {
    if (!profile.photo) {
      profilePhoto = null;
      return;
    }
    let cancelled = false;
    api
      .readProfileThumb()
      .then((data) => {
        if (!cancelled) profilePhoto = `data:image/jpeg;base64,${data}`;
      })
      .catch(() => {
        if (!cancelled) profilePhoto = null;
      });
    return () => {
      cancelled = true;
    };
  });

  // Reloads when the month changes, when the page is opened again, and after
  // any entry is saved or deleted.
  $effect(() => {
    const current = month;
    void visit;
    void entriesStore.version;
    void load(current);
  });
</script>

<section class="px-8 pt-6 pb-4">
  <HomeHeader
    dark={settings.resolvedTheme === 'dark'}
    ontoggletheme={toggleTheme}
    profile={{ name: profile.name, subtitle: profile.subtitle, photoUrl: profile.photo ? profilePhoto : null }}
    onopenprofile={() => onopensettings('profile')}
  >
    {#snippet special()}
      <HeaderButton
        label="Streak: {streak?.current ?? 0} {streak?.current === 1 ? 'day' : 'days'}"
        testid="overview-streak"
        onclick={() => (streakOpen = true)}
      >
        <Flame
          class="size-5 {streak && streak.current > 0 ? 'fill-current text-[var(--accent-text)]' : 'text-muted-foreground'}"
        />
        <span class="font-medium" data-testid="streak-count">{streak?.current ?? 0}</span>
      </HeaderButton>
    {/snippet}

    <div class="flex items-center gap-2">
      <Button
        variant="outline"
        size="icon"
        aria-label="Previous month"
        data-testid="overview-previous-month"
        onclick={() => (month = addMonths(month, -1))}
      >
        <ChevronLeft />
      </Button>
      <span class="min-w-40 text-center text-lg font-medium" data-testid="overview-month">{monthName(month)}</span>
      <Button
        variant="outline"
        size="icon"
        aria-label="Next month"
        data-testid="overview-next-month"
        disabled={isCurrentMonth(month, today())}
        onclick={() => (month = addMonths(month, 1))}
      >
        <ChevronRight />
      </Button>
    </div>
    <Button class="ml-auto" data-testid="overview-add-entry" onclick={onaddentry}>
      <Plus />
      Add entry
    </Button>
  </HomeHeader>

  <ReflectionCard month={month} />

  {#if error}
    <p class="mt-8 text-sm text-destructive" role="alert" data-testid="overview-error">{error}</p>
  {:else if summary}
    <div class="mt-4 grid grid-cols-3 gap-4">
      <div class="col-span-2 h-full">
        <SpendingChart {summary} />
      </div>
      <Carousel {slides} />
      <EnvelopeDonut {summary} />
      {#if tithing}
        <TithingBlock summary={tithing} />
      {/if}
      <div class={tithing ? '' : 'col-span-2'}>
        <RecentEntries entries={recent} onviewall={() => onnavigate('entries')} />
      </div>
    </div>
  {:else}
    <p class="mt-10 text-sm text-muted-foreground" data-testid="overview-loading">Loading the month…</p>
  {/if}
</section>

{#if streakOpen}
  <StreakCalendar bind:open={streakOpen} month={month} onchange={() => load(month)} />
{/if}
