# ADR-2. Weighted rules for matching

**Status:** accepted for this course

## Decision

Weighted rules for matching

## Alternatives

- Embeddings
- LLM ranking
- two-sided matching [6]

## Reason

Scores can be explained (NFR-14); there is no real training data. Method [6] needs preference lists from both sides, and we do not have them.

## Trade-off

Similar words such as “programmer” and “developer” do not match.

## Sources

- [6] C. Haas, M. Hall, and S. L. Vlasnik, Heliyon, vol. 4, no. 6, 2018, https://doi.org/10.1016/j.heliyon.2018.e00634
