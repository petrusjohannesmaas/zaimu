// A counter the category screens watch to reload after a change, wherever the
// change came from.
let version = $state(0);

export const categoriesStore = {
  get version() {
    return version;
  },
  changed() {
    version += 1;
  },
};
