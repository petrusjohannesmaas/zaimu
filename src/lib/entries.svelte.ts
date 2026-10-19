// A counter the Entries page watches to reload its month after a save, edit or
// delete, wherever the change came from.
let version = $state(0);

export const entriesStore = {
  get version() {
    return version;
  },
  changed() {
    version += 1;
  },
};
