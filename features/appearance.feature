Feature: Appearance settings
  Settings, Appearance changes the theme and the accent colour. Changes apply
  immediately and survive a restart.

  Background:
    Given no settings are saved
    And the app has just started

  Scenario: First launch uses the system theme and Blue
    Then the app follows the system theme
    And the accent colour is "#3584e4"

  Scenario: The page offers the themes and the accent colours
    When I open Settings, Appearance
    Then the theme selector offers "System, Light, Dark" with "System" chosen
    And the accent swatches are "Blue, Teal, Green, Yellow, Orange, Red, Pink, Purple, Slate" with "Blue" chosen

  Scenario: Choosing the Light theme
    When I open Settings, Appearance
    And I choose the "Light" theme
    Then the app uses the "Light" theme
    And the window background is "#fafafb"

  Scenario: The dark theme uses the #1e1e1e background
    When I open Settings, Appearance
    And I choose the "Dark" theme
    Then the app uses the "Dark" theme
    And the window background is "#1e1e1e"

  Scenario: Choosing an accent
    When I open Settings, Appearance
    And I choose the "Purple" accent
    Then the accent colour is "#9141ac"
    And the sidebar stays grey and the open page's icon is in the accent colour

  Scenario: Theme and accent survive a restart
    When I open Settings, Appearance
    And I choose the "Dark" theme
    And I choose the "Teal" accent
    And the app restarts
    Then the app uses the "Dark" theme
    And the accent colour is "#2190a4"
    When I open Settings, Appearance
    Then the theme selector offers "System, Light, Dark" with "Dark" chosen
    And the accent swatches are "Blue, Teal, Green, Yellow, Orange, Red, Pink, Purple, Slate" with "Teal" chosen
