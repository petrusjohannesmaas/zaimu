Feature: Monthly reflection
  The owner writes a short look back on each month, prompted in the first week
  of the next one.

  Background:
    Given no settings are saved
    And the app has just started

  Scenario: The card shows in the first week
    Given it is 3 October 2026
    When I open the "Overview" page
    Then the reflection card asks about "September 2026"

  Scenario: The card is gone after the 7th
    Given it is 3 October 2026
    When I open the "Overview" page
    And I write a reflection "This month I saved more and cooked at home."
    When it is 10 October 2026
    And I open the "Overview" page
    Then there is no reflection card
    When I go back one month on the overview
    Then the reflection card shows "This month I saved more and cooked at home."

  Scenario: Editing an earlier month's reflection
    Given it is 10 October 2026
    And a reflection for "September 2026" of "I spent too much on coffee."
    When I open the "Overview" page
    And I go back one month on the overview
    Then the reflection card shows "I spent too much on coffee."
    When I edit the reflection to "I will make coffee at home."
    Then the reflection card shows "I will make coffee at home."
