Feature: Overview
  The owner opens the app on the month at a glance: what was spent, where it
  went, the latest entries and a carousel of observations.

  Background:
    Given no settings are saved
    And the app has just started

  Scenario: An empty month shows the empty-month slide
    When I open the "Home" page
    Then the overview shows the empty-month slide

  Scenario: Spending shows in the chart and the donut
    Given an entry earlier this month of "100.00" for "Groceries" with the note "Food shop"
    And an entry of "50.00" for "Coffee" with the note "Flat white"
    When I open the "Home" page
    Then the overview chart total is "R150.00"
    And the overview donut total is "R150.00"
    And the overview top categories are "Groceries, Coffee"

  Scenario: The five latest entries
    Given an entry of "10.00" for "Groceries" with the note "Entry one"
    And an entry of "11.00" for "Groceries" with the note "Entry two"
    And an entry of "12.00" for "Groceries" with the note "Entry three"
    And an entry of "13.00" for "Groceries" with the note "Entry four"
    And an entry of "14.00" for "Groceries" with the note "Entry five"
    And an entry of "15.00" for "Groceries" with the note "Entry six"
    When I open the "Home" page
    Then the overview lists the newest five entries as "Entry six, Entry five, Entry four, Entry three, Entry two"
    When I ask to view all entries
    Then the "Entries" page is open

  Scenario: Moving between months
    Given an entry of "25.00" for "Groceries" with the note "This month"
    And an entry last month of "75.00" for "Groceries" with the note "Last month"
    When I open the "Home" page
    Then the overview shows this month
    And the overview's next-month arrow is disabled
    When I go back one month on the overview
    Then the overview shows last month
    And the overview chart total is "R75.00"
    When I go forward one month on the overview
    Then the overview shows this month

  Scenario: The carousel pauses on hover
    Given an entry of "20.00" for "Groceries" with the note "Food shop"
    When I open the "Home" page
    Then the carousel shows the Spent slide
    When I hover over the carousel
    Then the carousel stays on the same slide
    When I move the pointer off the carousel
    Then the carousel moves to the next slide

  Scenario: Adding an entry from Home
    When I open the "Home" page
    And I click Add entry on Home
    And I enter an amount of "45.00" and a note of "Coffee"
    And I choose the "Coffee" category
    Then the envelope is "Want"
    When I save the entry
    Then "Coffee" shows in Recent entries

  Scenario: The Home header fits the smallest window
    Given it is 15 September 2026
    When I set the window to 1024 by 640
    Then the Home header shows "September 2026" and Add entry in one row without overlap
    When I set the window to 1366 by 768
    Then the Home header shows "September 2026" and Add entry in one row without overlap
