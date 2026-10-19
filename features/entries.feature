Feature: Entries
  The owner records what was spent or received, finds it again on the Entries
  page, and can edit or delete it there.

  Background:
    Given no settings are saved
    And the app has just started

  Scenario: Adding a spent entry with Ctrl+N
    When I press Ctrl+N
    Then the entry form is open with today's date
    When I enter an amount of "45.50" and a note of "Groceries for the week"
    And I save the entry
    Then the entry form is closed
    When I open the "Entries" page
    Then "Groceries for the week" shows under today with "R45.50"

  Scenario: Adding a received entry
    When I press Ctrl+N
    And I choose the received kind
    Then the category list offers "Salary, Side income, Gift received"
    And the form has no envelope
    When I enter an amount of "18,000.00" and a note of "Monthly salary"
    And I save the entry
    When I open the "Entries" page
    Then "Monthly salary" shows under today with "+R18,000.00"

  Scenario: Changing the envelope on one entry
    When I press Ctrl+N
    And I enter an amount of "30.00" and a note of "Coffee and a croissant"
    And I choose the "Coffee" category
    Then the envelope is "Want"
    When I choose the "Need" envelope
    And I save the entry
    When I open the "Entries" page
    And I open the "Coffee and a croissant" entry
    Then the envelope is "Need"

  Scenario: Refusing a future date
    When I press Ctrl+N
    And I enter an amount of "10.00"
    And I choose a date one year ahead
    And I save the entry
    Then the form says "The date cannot be after today"

  Scenario: Refusing a zero amount
    When I press Ctrl+N
    And I enter an amount of "0"
    And I save the entry
    Then the form says "above R0.00"

  Scenario: The next-month arrow is disabled on the current month
    When I open the "Entries" page
    Then the next-month arrow is disabled

  Scenario: Filtering and searching a month
    Given an entry of "100.00" for "Groceries" with the note "Food shop"
    And an entry of "25.00" for "Coffee" with the note "Flat white"
    When I open the "Entries" page
    And I filter by the "Want" envelope
    Then only "Flat white" shows
    When I filter by all envelopes
    And I search for "food"
    Then only "Food shop" shows

  Scenario: Editing an entry
    Given an entry of "20.00" for "Groceries" with the note "Bread"
    When I open the "Entries" page
    And I open the "Bread" entry
    When I choose the "Want" envelope
    And I save the entry
    Then the entry form is closed
    When I open the "Bread" entry
    Then the envelope is "Want"

  Scenario: Deleting an entry asks first
    Given an entry of "20.00" for "Groceries" with the note "Bread"
    When I open the "Entries" page
    And I open the "Bread" entry
    And I ask to delete the entry
    Then the delete question is shown
    When I cancel the delete
    Then "Bread" shows under today with "R20.00"
    When I open the "Bread" entry
    And I ask to delete the entry
    And I confirm the delete
    Then no entries show
