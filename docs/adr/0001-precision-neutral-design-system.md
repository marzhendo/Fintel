---
status: accepted
---

# Adopt Precision Neutral Fintech Design System (Light-First, Zero Violet)

Earlier design prompts (`docs/UI-Design.md`) paired an emerald primary color with a purple/violet AI accent and pastel-tinted cards, which resulted in visual clutter and mixed semantic signals (green meant both "primary button" and "positive cash flow"). We decided to pivot to a Precision Neutral Fintech system (stone-neutral canvas `#F7F7F5`, flat white `1px`-bordered cards, Ink Slate `#111827` primary actions, and Cobalt Blue `#2563EB` focus/selection) built on Light Mode first with dark-ready CSS custom properties. This keeps green, amber, and red strictly reserved for financial meaning (income/safe, caution, over-budget/danger) and eliminates AI-slop violet aesthetics.

## Considered Options

- **Warm Editorial & Calm Forest** (warm off-white + deep pine accent): warmer feel, but still shares hue space between primary UI chrome and positive financial status.
- **Dark-First Precision**: strong contrast, but doubles QA surface for charts and contrast tuning in v1.
- **Precision Neutral Fintech, Light-First (Chosen)**: highest scannability for dense desktop financial tables and budgets, clean separation of UI chrome vs financial semantics, and straightforward path to Dark Mode via semantic tokens.
