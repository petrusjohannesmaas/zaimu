// Which wishes the wish fund covers completely, and the ones that just became
// ready so the app can say "Go buy it". Every entry or wish change refreshes it.
import { api, type Wish } from './api';

let ready = $state<Wish[]>([]);
let celebrating = $state<Wish[]>([]);
let initialised = false;

// A wish already waiting in the celebration queue is not queued twice.
const queued = new Set<number>();

export const wishesStore = {
  get ready(): Wish[] {
    return ready;
  },
  get hasReady(): boolean {
    return ready.length > 0;
  },
  get celebrating(): Wish[] {
    return celebrating;
  },

  // Reads the ready wishes. On the first read it only fills the list, so a
  // wish that was already ready at launch does not pop up.
  async refresh(): Promise<Wish[]> {
    try {
      const list = await api.readyWishes();
      const fresh = initialised ? list.filter((wish) => !queued.has(wish.id)) : [];
      ready = list;
      initialised = true;
      for (const wish of fresh) queued.add(wish.id);
      if (fresh.length > 0) celebrating = [...celebrating, ...fresh];
      return fresh;
    } catch {
      return [];
    }
  },

  dismiss(id: number) {
    queued.delete(id);
    celebrating = celebrating.filter((wish) => wish.id !== id);
  },

  reset() {
    ready = [];
    celebrating = [];
    queued.clear();
    initialised = false;
  },
};
