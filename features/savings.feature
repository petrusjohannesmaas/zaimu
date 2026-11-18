Feature: Savings
  Every saving fills a wish fund and general savings. The owner can burn
  savings for a real need and split both pots 40/60 again.

  Background:
    Given no settings are saved
    And the app has just started

  Scenario: A saving splits 40/60
    Given a saving of "1,000.00"
    When I open the "Home" page
    And I show the "Saved" carousel slide
    Then the carousel shows "Savings R600.00 · Wish fund R400.00"

  Scenario: Burning from general savings
    Given a saving of "1,000.00"
    When I open the "Savings" page
    And I ask to burn savings
    And I log what the burn paid for
    And I enter a burn of "500.00" for "Repairs" with the note "Bike repair"
    And I save the burn
    Then the burn overlay shows a message
    Then the savings pots show "R100.00" and "R400.00"
    When I close the burn overlay
    And I open the "Entries" page
    Then the "Bike repair" entry shows a flame

  Scenario: A burn that reaches the wish fund names the wish
    Given a saving of "1,000.00"
    And a wish called "Bicycle" costing "800.00"
    When I open the "Savings" page
    And I ask to burn savings
    And I log what the burn paid for
    And I enter a burn of "700.00" for "Repairs" with the note "Bike repair"
    And I save the burn
    Then the burn overlay names "Bicycle"

  Scenario: A burn above both pots is refused
    Given a saving of "100.00"
    When I open the "Savings" page
    And I ask to burn savings
    And I log what the burn paid for
    And I enter a burn of "150.00" for "Repairs" with the note "Too much"
    And I save the burn
    Then the burn form says "more than both savings pots"

  Scenario: The burn form does not offer the Saving envelope
    Given a saving of "100.00"
    When I open the "Savings" page
    And I ask to burn savings
    And I log what the burn paid for
    Then the burn form does not offer the "saving" envelope

  Scenario: Cancelling a burn saves nothing
    Given a saving of "100.00"
    When I open the "Savings" page
    And I ask to burn savings
    And I log what the burn paid for
    And I enter a burn of "50.00" for "Repairs" with the note "Cancelled"
    And I cancel the burn
    Then no burn was saved

  Scenario: Burn and Rebalance are disabled at zero
    When I open the "Savings" page
    Then the burn and rebalance buttons are disabled
    And the zero savings message shows

  Scenario: Rebalancing
    Given a saving of "1,000.00"
    And a burn of "700.00" for "Repairs" with the note "Bike repair"
    When I open the "Savings" page
    And I open the rebalance preview
    Then the rebalance shows "R180.00" and "R120.00"
    When I confirm the rebalance
    Then the savings pots show "R180.00" and "R120.00"

  Scenario: Deleting a saving that was already spent is blocked
    Given a saving of "1,000.00"
    And a burn of "700.00" for "Repairs" with the note "Bike repair"
    When I open the "Entries" page
    And I open the "Monthly saving" entry
    And I try to delete the entry
    Then the form says "already been spent"
