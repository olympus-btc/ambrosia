import { getAvailableNavigation } from "../features";

describe("notification navigation", () => {
  it.each([
    ["store", "/store/notifications"],
    ["freelance", "/freelancer/notifications"],
  ])("shows %s notifications only for admins", (businessType, notificationsRoute) => {
    const nonAdminNavigation = getAvailableNavigation(true, false, [], businessType);
    const adminNavigation = getAvailableNavigation(true, true, [], businessType);

    expect(nonAdminNavigation.some((item) => item.path === notificationsRoute)).toBe(false);
    expect(adminNavigation.some((item) => item.path === notificationsRoute)).toBe(true);
  });
});
