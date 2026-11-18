Feature: Profile
  The owner's name, subtitle and photo appear in the Home header's profile menu.

  Background:
    Given no settings are saved
    And the app has just started

  Scenario: No name offers Add your name
    When I open the "Home" page
    And I open the profile menu
    Then the header shows no initials
    And the profile menu offers "Add your name"
    When I follow "Add your name"
    Then the "Settings" page is open
    And the Profile settings are open

  Scenario: Setting a name shows initials
    When I open Settings, Profile
    And I set the profile name to "Petrus Johannes Maas"
    And I set the profile subtitle to "Money diary"
    And I save the profile
    When I open the "Home" page
    Then the header shows the initials "PM"
    When I open the profile menu
    Then the profile card shows the name "Petrus Johannes Maas"
    And the profile card shows the subtitle "Money diary"

  Scenario: Adding a photo
    When I open Settings, Profile
    And I choose the test image for the profile
    And I save the profile
    When I open the "Home" page
    Then the header shows the profile photo

  Scenario: Replacing the photo shows the new one
    Given I saved "wish-photo.png" as the profile photo
    When I save "wish-photo.webp" as the profile photo instead
    And I open the "Home" page
    And I open the profile menu
    Then the profile card's photo is the current profile thumbnail

  Scenario: The profile survives a restart
    When I open Settings, Profile
    And I set the profile name to "Petrus Maas"
    And I save the profile
    And the app restarts
    Then the header shows the initials "PM"
