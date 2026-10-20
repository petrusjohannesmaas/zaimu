Feature: Wishlist
  The wishlist holds up to three wishes, funded in priority order from the
  wish fund.

  Background:
    Given no settings are saved
    And the app has just started

  Scenario: Adding up to three wishes
    When I open the "Wishlist" page
    Then the wishlist asks for a first wish
    When I add a wish called "Bicycle" costing "1,000.00"
    And I add a wish called "Camera" costing "500.00"
    And I add a wish called "Desk" costing "250.00"
    Then the wishlist order is "Bicycle, Camera, Desk"
    And Add wish is disabled and says "Buy or remove a wish to add another"

  Scenario: A fourth wish cannot be added
    Given a wish called "Bicycle" costing "1,000.00"
    And a wish called "Camera" costing "500.00"
    And a wish called "Desk" costing "250.00"
    When I open the "Wishlist" page
    Then Add wish is disabled and says "Buy or remove a wish to add another"

  Scenario: Reordering moves the money
    Given a saving of "1,000.00"
    And a wish called "Bicycle" costing "300.00"
    And a wish called "Camera" costing "300.00"
    When I open the "Wishlist" page
    Then the wish fund shows "R400.00"
    And "Bicycle" holds "R300.00"
    And "Camera" holds "R100.00"
    When I drag "Camera" above "Bicycle"
    Then the wishlist order is "Camera, Bicycle"
    And "Camera" holds "R300.00"
    And "Bicycle" holds "R100.00"

  Scenario: A link that isn't http or https is refused
    When I open the "Wishlist" page
    And I start adding a wish
    And I enter the wish "Bicycle" costing "1,000.00"
    And I give it the link "ftp://example.com/bike"
    And I save the wish
    Then the wish form says "The link must start with http:// or https://"

  Scenario: Deleting a wish moves its money on
    Given a saving of "1,000.00"
    And a wish called "Bicycle" costing "300.00"
    And a wish called "Camera" costing "300.00"
    When I open the "Wishlist" page
    And I delete the wish "Bicycle"
    And I confirm the wish delete
    Then the wishlist no longer lists "Bicycle"
    And "Camera" holds "R300.00"
