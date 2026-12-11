# AGENTS.md — Shri Trimurti Sports Arena

Project-wide engineering, UI/UX design, and verification rules for **Shri Trimurti Sports Arena**.

> **Reference Documentation:** Follow the established design system and tokens in [`docs/redesign/design-system.md`](docs/redesign/design-system.md), asset inventory in [`docs/redesign/asset-requirements.md`](docs/redesign/asset-requirements.md), and audit logs in `docs/redesign/`.

---

## Design Philosophy

Shri Trimurti Sports Arena is an authentic sports booking and management platform, not a generic SaaS product.

All interfaces must feel professionally designed, intentional, premium, and production-ready.

---

## Mandatory Design Rules

- Follow the documented design system (`docs/redesign/design-system.md`).
- Maintain consistent typography, spacing, and brand colours.
- Prioritize booking usability and conversion.
- Use authentic sports photography.
- Design mobile-first.
- Use clear visual hierarchy.
- Keep layouts intentional and uncluttered.
- Use reusable components.
- Provide accessible interaction states (WCAG 2.2 AA contrast, focus indicators, semantic HTML, ARIA labels, touch target sizing, and `prefers-reduced-motion` support).
- Maintain realistic and truthful content.

---

## Prohibited Design Patterns

- Excessive gradients.
- Unnecessary glassmorphism.
- Glowing buttons and borders.
- Decorative floating elements.
- Repetitive rounded card layouts.
- Generic AI-generated illustrations.
- Fake reviews or statistics.
- Excessive pill-shaped elements.
- Unnecessary animation.
- Generic marketing copy.
- Unsupported business claims.

---

## Functional Preservation

- Preserve existing API contracts.
- Preserve database schemas.
- Preserve authentication and authorization.
- Preserve booking and concurrent reservation logic.
- Preserve payment and verification workflows.
- Preserve Redis and transactional safeguards.
- Preserve WhatsApp integrations.
- Preserve existing admin functionality.

Backend or business logic changes require separate explicit approval.

---

## Development Workflow

- Inspect existing components before making changes.
- Reuse existing dependencies where appropriate.
- Avoid unnecessary architectural rewrites.
- Implement one redesign phase at a time.
- Inspect rendered interfaces using browser tools.
- Validate desktop and mobile layouts.
- Run relevant tests after changes.
- Report any limitations or unverified functionality.
- Do not claim completion without verification.
