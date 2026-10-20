Feature: CSV export
  The owner takes a month or the whole diary to a spreadsheet.

  Background:
    Given no settings are saved
    And the app has just started

  Scenario: Exporting this month
    Given an entry earlier this month of "12.50" for "Coffee" with the note "This month coffee"
    And an entry last month of "9.00" for "Coffee" with the note "Last month coffee"
    When I open Settings, Data
    And I export this month to "this-month.csv"
    Then the exported file "this-month.csv" has 1 entry
    And the exported file "this-month.csv" has the columns "Date,Type,Envelope,Category,Amount,Note,Paid from savings,Wish"
    And the exported file "this-month.csv" lists the note "This month coffee" with the amount "12.50"
    And the exported file "this-month.csv" does not list "Last month coffee"

  Scenario: Exporting all entries
    Given an entry earlier this month of "12.50" for "Coffee" with the note "This month coffee"
    And an entry last month of "9.00" for "Coffee" with the note "Last month coffee"
    When I open Settings, Data
    And I export all entries to "all.csv"
    Then the exported file "all.csv" has 2 entries
    And the exported file "all.csv" lists the note "This month coffee" with the amount "12.50"
    And the exported file "all.csv" lists the note "Last month coffee" with the amount "9.00"
