// Set by an end-to-end scenario so the image dialog returns a fixture path.
interface Window {
  __zaimuImagePath?: string;
  // Set by an end-to-end scenario so the screens use the same day as the
  // backend clock.
  __zaimuToday?: string;
  // Set by an end-to-end scenario so the CSV save dialog returns its path.
  __zaimuSavePath?: string;
}
