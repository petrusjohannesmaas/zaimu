Feature: App shell
  The app opens on the Overview. An accent-coloured sidebar holds the Zaimu
  logo and the four pages, and the content panel curves over it.

  Background:
    Given no settings are saved
    And the app has just started

  Scenario: The app opens on the Overview
    Then the "Overview" page is open
    And the "Overview" icon is marked

  Scenario: The sidebar shows the logo and the four pages
    Then the sidebar shows the logo and "Overview, Entries, Wishlist, Settings"

  Scenario: The sidebar shows About and a theme toggle at the bottom
    Then the sidebar shows About and a theme toggle below the pages

  Scenario: The About dialog says what Zaimu is
    When I open About
    Then the About dialog describes Zaimu and names its developer
    When I close About
    Then the About dialog is closed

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
    When I open the "Settings" page
    Then the "Settings" page is open
    And the "Settings" icon is marked

  Scenario: Every page fits 1366 by 768 without scrolling sideways
    When I set the window to 1366 by 768
    Then every page fits without scrolling sideways

  Scenario: Every control on every page shows a focus ring
    Then every control on every page shows a focus ring
