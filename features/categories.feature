Feature: Categories
  Settings, Categories lists the seeded categories and lets the owner add,
  rename, reorder, archive and delete them.

  Background:
    Given no settings are saved
    And the app has just started

  Scenario: Listing the categories
    When I open Settings, Categories
    Then the category list has 15 spending and 3 income categories
    And "Groceries" is a spending category with the "Need" envelope and the "shopping-cart" icon
    And "Salary" is an income category

  Scenario: Adding a category with a custom icon
    When I open Settings, Categories
    And I add a spending category called "Ice cream" with the envelope "Want"
    And I give it the icon "ice-cream-cone"
    And I save the category
    Then the category "Ice cream" shows with the icon "ice-cream-cone"
    When I press Ctrl+N
    Then the category list offers "Ice cream" among the spending categories

  Scenario: Renaming a category renames past entries
    Given an entry of "20.00" for "Groceries" with the note "Bread"
    When I open Settings, Categories
    And I rename "Groceries" to "Food"
    When I open the "Entries" page
    Then "Bread" shows under today with "R20.00"
    And the entry for "Bread" names the category "Food"

  Scenario: Archiving hides a category from the entry form
    When I open Settings, Categories
    And I archive "Coffee"
    When I press Ctrl+N
    Then the category list does not offer "Coffee"

  Scenario: Only unused categories can be deleted
    Given an entry of "20.00" for "Groceries" with the note "Bread"
    When I open Settings, Categories
    Then "Groceries" has no delete button
    And "Snacks" has a delete button
    When I delete "Snacks"
    And I confirm the delete
    Then the category "Snacks" is gone

  Scenario: An unknown icon name cannot be saved
    When I open Settings, Categories
    And I start adding a category
    And I type the icon name "not-a-real-icon"
    Then the icon picker says "No Lucide icon called not-a-real-icon"
    And the icon save button is disabled
