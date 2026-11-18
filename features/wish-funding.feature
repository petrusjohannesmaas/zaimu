Feature: Wish funding
  A wish the fund covers says "Go buy it". Buying writes one entry from the
  wish fund, and a bought wish can be put back or given away.

  Background:
    Given no settings are saved
    And the app has just started

  Scenario: A saving that completes a wish says go buy it
    Given a wish called "Bicycle" costing "1,000.00"
    When I open the "Wishlist" page
    And I press Ctrl+N
    And I enter an amount of "2,500.00"
    And I choose the "Savings" category
    And I save the entry
    Then the wish celebration says "You've saved for the Bicycle. Go buy it!"
    And the Wishlist icon shows a dot
    When I close the wish celebration
    Then the "Bicycle" card says "Ready to buy"

  Scenario: A lower price makes a wish ready
    Given a saving of "2,500.00"
    And a wish called "Bicycle" costing "2,000.00"
    When I open the "Wishlist" page
    And I edit the wish "Bicycle"
    And I enter the wish "Bicycle" costing "1,000.00"
    And I save the wish
    Then the wish celebration says "You've saved for the Bicycle. Go buy it!"

  Scenario: Buying a funded wish
    Given a saving of "2,500.00"
    And a wish called "Bicycle" costing "1,000.00"
    When I open the "Wishlist" page
    And I click Bought on "Bicycle"
    Then the buy form shows "The wish fund pays R1,000.00"
    When I save the bought wish
    Then the wishlist shows "Bicycle" under Bought
    And the "Bicycle" entry shows a star

  Scenario: A bought wish's entry shows the star and cannot be edited
    Given a saving of "2,500.00"
    And a wish called "Bicycle" costing "1,000.00"
    When I open the "Wishlist" page
    And I click Bought on "Bicycle"
    And I save the bought wish
    Then the "Bicycle" entry shows a star
    And the "Bicycle" entry shows no flame
    When I open the "Bicycle" entry
    And I save the entry
    Then the form says "Use Put back on the Wishlist to change it"

  Scenario: Buying before a wish is funded
    Given a saving of "1,000.00"
    And a wish called "Bicycle" costing "1,000.00"
    When I open the "Wishlist" page
    And I click Bought on "Bicycle"
    Then the buy form shows "The wish fund pays R400.00"
    And the buy form shows "R600.00 of this comes from this month's money"
    When I save the bought wish
    Then the wishlist shows "Bicycle" under Bought

  Scenario: Putting a wish back
    Given a saving of "2,500.00"
    And a wish called "Bicycle" costing "1,000.00"
    When I open the "Wishlist" page
    And I click Bought on "Bicycle"
    And I save the bought wish
    And I put the wish "Bicycle" back
    And I confirm the put back
    Then the wishlist order is "Bicycle"
    And the wish fund shows "R1,000.00"

  Scenario: Giving a bought item away
    Given a saving of "2,500.00"
    And a wish called "Bicycle" costing "1,000.00"
    When I open the "Wishlist" page
    And I click Bought on "Bicycle"
    And I save the bought wish
    When I give the wish "Bicycle" away
    Then a sparkle showed while the card went
    And the wishlist has no bought wishes
    And the "Bicycle" entry keeps its star

  Scenario: The Top wish slide
    Given a saving of "2,500.00"
    And a wish called "Bicycle" costing "1,000.00"
    When I open the "Home" page
    And I show the "Top wish" carousel slide
    Then the carousel headline is "Bicycle"
    And the Top wish shows "R1,000.00 · R1,000.00 saved"
    And the Top wish shows "On the list 1 day"

  Scenario: A rebalance that funds a wish says go buy it
    Given a saving of "1,000.00"
    And a wish called "Bicycle" costing "400.00" that is bought
    And a wish called "Kettle" costing "240.00"
    And any wish celebration is closed
    When I open the "Savings" page
    And I open the rebalance preview
    And I confirm the rebalance
    Then the savings pots show "R360.00" and "R240.00"
    And the wish celebration says "You've saved for the Kettle. Go buy it!"
