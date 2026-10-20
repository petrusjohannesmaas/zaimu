Feature: Tithing
  The overview shows the share of all income that went to the tithing category
  and what is left to reach the 10% target.

  Background:
    Given no settings are saved
    And the app has just started

  Scenario: No income yet
    When I open the "Overview" page
    Then the tithing block says "No income logged yet"

  Scenario: Short of the target
    Given an income of "10,000.00" for "Salary" with the note "Monthly salary"
    And tithing of "800.00" with the note "Church"
    When I open the "Overview" page
    Then the tithing block shows "8.0%"
    And the tithing block shows "R200.00 to reach 10%"
    And the tithing block shows an income of "R10,000.00"

  Scenario: Target reached
    Given an income of "10,000.00" for "Salary" with the note "Monthly salary"
    And tithing of "1,000.00" with the note "Church"
    When I open the "Overview" page
    Then the tithing block shows "Target reached"

  Scenario: Archiving Tithing hides the block
    Given an income of "10,000.00" for "Salary" with the note "Monthly salary"
    When I archive the "Tithing" category
    And I open the "Overview" page
    Then the tithing block is hidden
