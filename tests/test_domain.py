from campus.domain import score


def test_weights_reasons_and_duplicate_answers():
    points, reasons = score(
        {"interests": ["a", "a", "b"], "skills": ["x"]},
        {"interests": ["b", "a"], "skills": ["x"]},
        {"interests": {"a": "A", "b": "B"}, "skills": {"x": "X"}},
    )
    assert points == 12
    assert reasons == ["A", "B", "X"]
