Feature: App shell
  The app opens on Home. A grey sidebar holds the Zaimu logo, the four pages,
  Settings and a Log out button that is not available yet. The content panel
  curves over the sidebar.

  Background:
    Given no settings are saved
    And the app has just started

  Scenario: The app opens on Home
    Then the "Home" page is open
    And the "Home" icon is marked

  Scenario: The sidebar shows the logo, the four pages, Settings and Log out
    Then the sidebar shows the logo and "Home, Entries, Wishlist, Savings"
    And the sidebar footer holds Settings, then Log out

  Scenario: Log out is not available yet
    When I hover "sidebar-logout"
    Then a tooltip reads "Log out is not available yet"
    When I click "sidebar-logout"
    Then the "Home" page is open

  Scenario: Settings, Info says what Zaimu is
    When I open Settings, Info
    Then the Info section contains "Kakeibo" and "Petrus Maas"

  Scenario: The theme toggle switches between light and dark
    When I flip the theme
    Then the app is in the other theme

  Scenario: The sidebar leaves even space around its logo and icons
    Then the logo and icons are the same distance from the sidebar's left edge and the content panel

  Scenario: The pages sit in the middle of the sidebar
    Then the pages are centred between the logo and the bottom icons

  Scenario: Moving between pages
    When I open the "Entries" page
    Then the "Entries" page is open
    And the "Entries" icon is marked
    When I open the "Wishlist" page
    Then the "Wishlist" page is open
    And the "Wishlist" icon is marked
    When I open the "Savings" page
    Then the "Savings" page is open
    And the "Savings" icon is marked
    When I open the "Settings" page
    Then the "Settings" page is open
    And the "Settings" icon is marked

  Scenario: Every page fits 1366 by 768 without scrolling sideways
    When I set the window to 1366 by 768
    Then every page fits without scrolling sideways

  Scenario: Every control on every page shows a focus ring
    Then every control on every page shows a focus ring
