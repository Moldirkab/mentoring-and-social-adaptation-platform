# ADR-4. Alerts: keyword rules and human review

**Status:** accepted for this course

## Decision

Alerts: keyword rules and human review

## Alternatives

- External AI service
- own ML model now

## Reason

Text stays inside (FR-47) and a person decides (FR-45). Research shows that the messages around a text help detection [7], so a context model is a later step.

## Trade-off

Rules miss hidden meaning and give false alerts.

## Sources

- [7] F. Hu et al., Proc. LREC 2026, https://aclanthology.org/2026.lrec-1.791/
