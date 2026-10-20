Feature: App window
  The app opens straight to the overview, with no sign-in screen. It starts at
  1366 by 768 in a window without a title bar.

  Scenario: The app opens without signing in
    When the app starts
    Then the main area is open with no sign-in screen

  Scenario: The window has no title bar
    When the app starts
    Then the main window is not decorated

  Scenario: The window starts at 1366 by 768
    When the app starts
    Then the window is 1366 by 768
