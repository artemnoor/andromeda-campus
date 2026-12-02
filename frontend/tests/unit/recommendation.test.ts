import { expect, test } from "vitest";
import { toggleAnswer } from "../../src/features/recommendation";

test("changes one answer without mutating earlier choices", () => {
  const answers = { interests: ["coding"], time: ["light"] };
  expect(toggleAnswer(answers, "interests", "robots")).toEqual({ interests: ["coding", "robots"], time: ["light"] });
  expect(toggleAnswer(answers, "interests", "coding")).toEqual({ time: ["light"] });
  expect(answers.interests).toEqual(["coding"]);
});
