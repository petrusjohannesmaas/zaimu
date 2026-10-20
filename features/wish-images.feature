Feature: Wish images
  A wish can carry a picture that comes in by choosing a file, pasting or
  dropping, with a square crop. The kept original can be re-cropped later.

  Background:
    Given no settings are saved
    And the app has just started

  Scenario: Choosing an image and cropping it
    When I open the "Wishlist" page
    And I add a wish called "Bicycle" costing "1,000.00"
    And I edit the wish "Bicycle"
    And I choose the test image
    Then the image cropper is shown
    When I make the crop smaller
    And I save the wish
    Then the wish card shows an image

  Scenario: Re-cropping keeps the original
    When I open the "Wishlist" page
    And I add a wish called "Bicycle" costing "1,000.00"
    And I edit the wish "Bicycle"
    And I choose the test image
    And I save the wish
    Then the wish card shows an image
    When I remember the original image
    And I edit the wish "Bicycle"
    And I make the crop smaller
    And I save the wish
    Then the original image is unchanged

  Scenario: Opening the full image and closing it with Esc
    When I open the "Wishlist" page
    And I add a wish called "Bicycle" costing "1,000.00"
    And I edit the wish "Bicycle"
    And I choose the test image
    And I save the wish
    Then the wish card shows an image
    When I open the wish image
    Then the full image is shown
    When I press Escape
    Then the full image is closed
