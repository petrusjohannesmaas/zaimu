<script lang="ts">
  import { ChevronLeft, ChevronRight } from '@lucide/svelte';
  import { CAROUSEL_INTERVAL_MS } from '$lib/carousel';
  import type { CarouselSlide, SlideImage } from '$lib/overview';
  import slideInsight from '../../assets/illustrations/slide-insight.webp';
  import slideSaved from '../../assets/illustrations/slide-saved.webp';
  import slideSpent from '../../assets/illustrations/slide-spent.webp';
  import slideSurprises from '../../assets/illustrations/slide-surprises.webp';
  import slideWants from '../../assets/illustrations/slide-wants.webp';

  let { slides }: { slides: CarouselSlide[] } = $props();

  const images: Record<SlideImage, string> = {
    spent: slideSpent,
    wants: slideWants,
    saved: slideSaved,
    surprises: slideSurprises,
    insight: slideInsight,
  };

  let index = $state(0);
  let paused = $state(false);
  // Read once: the system setting only changes the behaviour on the next open.
  const reducedMotion = $state(
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true,
  );

  const current = $derived(slides[Math.min(index, Math.max(slides.length - 1, 0))]);

  // A new month starts at the first slide.
  $effect(() => {
    void slides;
    index = 0;
  });

  $effect(() => {
    const count = slides.length;
    if (count <= 1 || paused || reducedMotion) return;
    const timer = setInterval(() => {
      index = (index + 1) % count;
    }, CAROUSEL_INTERVAL_MS);
    return () => clearInterval(timer);
  });

  function show(next: number) {
    if (slides.length === 0) return;
    index = (next + slides.length) % slides.length;
  }
</script>

{#if current}
  <section
    class="relative flex h-full flex-col overflow-hidden rounded-2xl bg-[var(--accent-card)] text-white shadow-sm"
    aria-roledescription="carousel"
    aria-label="Month at a glance"
    data-testid="carousel"
    data-slide={current.id}
    data-paused={paused}
    onmouseenter={() => (paused = true)}
    onmouseleave={() => (paused = false)}
  >
    {#if current.photo !== undefined || current.id === 'top-wish'}
      <div class="flex min-h-0 flex-1 items-center gap-4 p-6">
        <div class="h-full w-3/5 shrink-0 overflow-hidden rounded-xl bg-black/10">
          <img src={current.photo ?? images.insight} alt="" class="h-full w-full object-cover" data-testid="carousel-wish-photo" />
        </div>
        <div class="min-w-0 flex-1">
          <p class="text-xs font-medium tracking-wider text-white/70 uppercase" data-testid="carousel-title">{current.title}</p>
          <p class="mt-2 text-2xl font-semibold" data-testid="carousel-headline">{current.headline}</p>
          <p class="mt-1 text-sm text-white/85" data-testid="carousel-body">{current.body}</p>
          <div class="mt-3 h-2 overflow-hidden rounded-full bg-white/20" role="presentation">
            <div class="h-full rounded-full bg-white" style:width="{current.progressPercent ?? 0}%"></div>
          </div>
          <p class="mt-1.5 text-xs text-white/80" data-testid="carousel-wish-days">{current.daysLabel}</p>
        </div>
      </div>
    {:else}
      <div class="flex min-h-0 flex-1 gap-4 px-6 pt-6">
        <div class="flex min-w-0 flex-1 flex-col justify-center">
          <p class="text-xs font-medium tracking-wider text-white/70 uppercase" data-testid="carousel-title">{current.title}</p>
          {#if current.headline}
            <p class="mt-1 text-[1.75rem] leading-tight font-semibold" data-testid="carousel-headline">{current.headline}</p>
          {/if}
          <p class="mt-1 text-sm text-white/85" data-testid="carousel-body">{current.body}</p>
        </div>
        <!-- A fixed width at the full height, so the image is the same size on every slide.
             Absolute, so it never makes the row taller. -->
        <div class="relative w-[45%] shrink-0">
          <img src={images[current.image]} alt="" class="absolute inset-0 h-full w-full object-contain" />
        </div>
      </div>
    {/if}

    <div class="flex items-center justify-between px-4 pt-2 pb-4">
      <button
        type="button"
        aria-label="Previous slide"
        data-testid="carousel-previous"
        class="grid size-8 place-items-center rounded-full text-white/80 transition-colors hover:bg-white/15 hover:text-white"
        onclick={() => show(index - 1)}
      >
        <ChevronLeft size={18} />
      </button>
      <div class="flex items-center gap-1.5">
        {#each slides as slide, dot (slide.id)}
          <button
            type="button"
            aria-label="Show {slide.title}"
            aria-current={dot === index ? 'true' : undefined}
            data-testid="carousel-dot"
            class="h-1.5 rounded-full transition-all {dot === index ? 'w-5 bg-white' : 'w-1.5 bg-white/40 hover:bg-white/70'}"
            onclick={() => show(dot)}
          ></button>
        {/each}
      </div>
      <button
        type="button"
        aria-label="Next slide"
        data-testid="carousel-next"
        class="grid size-8 place-items-center rounded-full text-white/80 transition-colors hover:bg-white/15 hover:text-white"
        onclick={() => show(index + 1)}
      >
        <ChevronRight size={18} />
      </button>
    </div>
  </section>
{/if}
