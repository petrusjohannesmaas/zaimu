Feature: Profile
  The owner's name, subtitle and photo appear in the overview header.

  Background:
    Given no settings are saved
    And the app has just started

  Scenario: No name shows Add your name
    When I open the "Overview" page
    Then the header shows "?"
    And the header offers "Add your name"
    When I follow "Add your name"
    Then the "Settings" page is open
    And the Profile settings are open

  Scenario: Setting a name shows initials
    When I open Settings, Profile
    And I set the profile name to "Petrus Johannes Maas"
    And I set the profile subtitle to "Money diary"
    And I save the profile
    When I open the "Overview" page
    Then the header shows the initials "PM"
    And the header shows the name "Petrus Johannes Maas"
    And the header shows the subtitle "Money diary"

  Scenario: Adding a photo
    When I open Settings, Profile
    And I choose the test image for the profile
    And I save the profile
    When I open the "Overview" page
    Then the header shows the profile photo

  Scenario: The profile survives a restart
    When I open Settings, Profile
    And I set the profile name to "Petrus Maas"
    And I save the profile
    And the app restarts
    Then the header shows the initials "PM"
