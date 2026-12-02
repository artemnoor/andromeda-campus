import os
from datetime import datetime

FORMATS = ("onsite", "online", "hybrid")
RECRUITMENT = ("open", "closed", "planned", "unknown")
DIMENSIONS = ("interests", "skills", "growth", "goals", "format", "time", "learning")
WEIGHTS = {
    key: int(os.getenv(f"CAMPUS_WEIGHT_{key.upper()}", value))
    for key, value in zip(DIMENSIONS, (5, 2, 4, 3, 3, 2, 1))
}
if any(weight < 0 for weight in WEIGHTS.values()):
    raise ValueError("Recommendation weights must be nonnegative")


def score(answers, profile, labels):
    points = 0
    reasons = []
    for key, weight in WEIGHTS.items():
        matches = sorted(set(answers.get(key, ())) & set(profile.get(key, ())))
        if weight and matches:
            points += weight * len(matches)
            reasons.extend(labels[key][value] for value in matches)
    return points, list(dict.fromkeys(reasons))


def upcoming(event, now: datetime) -> bool:
    return event["state"] == "scheduled" and event["starts_at"] >= now
