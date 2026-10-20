Feature: Streak
  The owner keeps a run of days with something logged, and can mark a day with
  nothing spent so it still counts.

  Background:
    Given no settings are saved
    And the app has just started

  Scenario: Logging today extends the streak
    Given it is 20 October 2026
    And an entry on 18 October 2026 of "10.00" for "Groceries"
    And an entry on 19 October 2026 of "10.00" for "Groceries"
    And an entry on 20 October 2026 of "10.00" for "Groceries"
    When I open the "Overview" page
    Then the streak shows "3"
    When I open the streak calendar
    Then the longest streak is "3 days"

  Scenario: A missed day resets the streak
    Given it is 20 October 2026
    And an entry on 17 October 2026 of "10.00" for "Groceries"
    And an entry on 20 October 2026 of "10.00" for "Groceries"
    When I open the "Overview" page
    Then the streak shows "1"

  Scenario: Marking a past day as nothing spent repairs it
    Given it is 20 October 2026
    And an entry on 18 October 2026 of "10.00" for "Groceries"
    And an entry on 20 October 2026 of "10.00" for "Groceries"
    When I open the "Overview" page
    Then the streak shows "1"
    When I open the streak calendar
    And I mark 19 October 2026 as nothing spent
    Then the 19 October 2026 calendar day is marked nothing spent
    And the streak shows "3"

  Scenario: A backfilled entry counts for its date
    Given it is 20 October 2026
    And an entry on 18 October 2026 of "10.00" for "Groceries"
    And an entry on 20 October 2026 of "10.00" for "Groceries"
    When I open the "Overview" page
    Then the streak shows "1"
    When I press Ctrl+N
    And I enter an amount of "10.00" and a note of "Backfilled"
    And I enter a date of "19 October 2026"
    And I save the entry
    Then the streak shows "3"
