import { index, route, type RouteConfig } from "@react-router/dev/routes";

export default [
  index("home.tsx"),
  route("organizations", "organizations.tsx"),
  route("organizations/categories/:category", "club-category.tsx"),
  route("organizations/:slug", "organization.tsx"),
  route("events", "events.tsx"),
  route("events/:slug", "event.tsx"),
  route("discover", "discover.tsx"),
  route("discover/:id", "recommendation.tsx"),
  route("favorites", "favorites.tsx"),
  route("feedback", "feedback.tsx"),
  route("moderation", "moderation.tsx"),
  route("*", "missing.tsx"),
] satisfies RouteConfig;
