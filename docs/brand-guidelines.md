# Fintel — Brand & Visual Identity Guidelines

> Source of truth for Fintel's visual identity, tone of voice, color tokens, typography, and motion principles.

## 1. Brand Essence

- **Product:** Fintel — Offline-first personal finance desktop app.
- **Positioning:** Calm, precise, private money tool for daily cash flow, budgeting, and saving goals. Zero cloud tracking, zero subscription lock-in.
- **No Tagline Slop:** Do **not** use generic wellness taglines like *"Financial Wellness"* or *"Empower your finances"*. In the app chrome, show the clean wordmark **Fintel** alone.

## 2. Voice & Copywriting Rules

Inspired by Lunch Money, YNAB, and Mercury: human, direct, calm, and completely free of technical or AI-generated jargon.

| Principle | Do | Don't |
|---|---|---|
| Plain human words | *"Batas jatah"*, *"Sisa minggu lalu"*, *"Catat setoran tabungan ini?"* | *"Plafon jatah nominal (envelope)"*, *"carry-over"*, *"Saya mendeteksi setoran tabungan. Mohon konfirmasi rinciannya:"* |
| Action-first buttons | `Catat`, `Simpan`, `Pindah Dana`, `Tandai Lunas`, `Bagi Otomatis` | `Submit`, `Konfirmasi Eksekusi`, `Perbarui Saran Cerdas` |
| Strict language consistency | 100% Indonesian in `id`, 100% English in `en` | Mixing `"MONTHLY BALANCE"`, `"Default"`, `"carry"`, `"Due:"` into Indonesian UI |
| Honest system status | `"Ollama aktif · qwen2.5:3b"`, `"Ollama belum aktif"` | Hiding AI state or faking intelligence with purple sparkle gradients |

Refer to [GLOSSARY.md](../GLOSSARY.md) for all canonical Indonesian and English domain terms.

## 3. Color System — Precision Neutral Fintech (Light Mode v1)

Built on semantic CSS custom properties so Dark Mode can be added cleanly in a future theme block. **Violet/purple is strictly forbidden** across UI chrome, badges, buttons, and AI elements.

### Surfaces & Borders
| Token | Value | Usage |
|---|---|---|
| `--bg-canvas` | `#F7F7F5` | App window & main scroll canvas (warm stone-neutral) |
| `--bg-sidebar` | `#F2F2EF` | Left navigation rail |
| `--bg-surface` | `#FFFFFF` | Primary cards, tables, modals, popovers |
| `--bg-surface-subtle` | `#F9F9F8` | Table headers, secondary panels, input fills |
| `--bg-surface-hover` | `#F1F1EE` | Row hover, subtle button hover |
| `--border-hairline` | `#E5E7EB` | Default `1px` structural card/table/input border |
| `--border-strong` | `#D1D5DB` | Hover/focused input borders, active dividers |

### Ink (Typography)
| Token | Value | Usage |
|---|---|---|
| `--ink-primary` | `#0F172A` | Primary headings, balances, active labels |
| `--ink-secondary` | `#475569` | Secondary labels, dates, subtext |
| `--ink-muted` | `#64748B` | Captions, placeholders, table column headers |

### Brand & Interactive Accents
| Token | Value | Usage |
|---|---|---|
| `--action-primary` | `#111827` | Primary CTA buttons (`+ Catat`, `Simpan`) |
| `--action-primary-hover` | `#1F2937` | Primary CTA hover |
| `--action-primary-ink` | `#FFFFFF` | Text on primary CTA |
| `--accent` | `#2563EB` | Active selection, focus rings, links, selected chips, progress neutral |
| `--accent-subtle` | `#EFF6FF` | Subtle tint for selected filter/chip backgrounds |

### Semantic Financial Status (Strictly for Numbers & Health)
| Token | Value | Subtle Tint | Usage |
|---|---|---|---|
| `--status-positive` | `#059669` | `#ECFDF5` | Income (`+Rp`), under-budget (<80%), healthy savings (≥20%), Ollama online |
| `--status-warning` | `#D97706` | `#FFFBEB` | Caution budget (80–100%), approaching due date, below savings target |
| `--status-danger` | `#DC2626` | `#FEF2F2` | Expense emphasis when needed, over-budget (>100%), overdue debt, destructive actions |

## 4. Typography & Numeric Precision

- **Display / Page Titles & Hero Balances:** `Plus Jakarta Sans`, weights `600`–`700`, tight tracking `-0.02em`, `text-wrap: balance`.
- **UI Body, Tables & Controls:** `Inter`, weights `400`–`600`, `text-wrap: pretty`, `-webkit-font-smoothing: antialiased`.
- **Mandatory Numeric Rules:**
  - Every currency value, percentage, date, and counter MUST use `font-variant-numeric: tabular-nums`.
  - Transaction amounts in tables/lists are right-aligned.
  - Format Indonesian Rupiah consistently (`Rp 1.250.000`, `Rp 0`, never raw `Rp 100000` in display text).

## 5. Surfaces, Geometry & Craft (`make-interfaces-feel-better`)

- **Concentric Border Radius:** `outerRadius = innerRadius + padding`.
  - Cards / Modals: `12px` (`rounded-xl`)
  - Inner inputs / buttons / rows: `8px` (`rounded-lg`)
  - Compact badges / tags: `6px` (`rounded-md`) — avoid oversized `32px` cards and pill-everything soup.
- **Hairlines over Heavy Shadows:** Use `1px solid var(--border-hairline)` for cards and tables; reserve layered subtle shadows strictly for elevated overlays (modals, popovers, toasts).
- **Hit Areas:** Minimum `40px` height for desktop interactive controls (`44px` where space allows).
- **Icons:** Single icon system (`Material Symbols Rounded`), stroke/weight aligned with adjacent text, colored via `currentColor` (no rainbow icon circles).
- **Press Feedback:** Primary and secondary buttons apply `active:scale-[0.96]` on press.

## 6. Motion & Transitions (`transitions-dev`)

- **Restraint:** No scroll-reveal fades, no 3D card tilt, no `transition: all`. Always enumerate exact properties (`transform`, `opacity`, `background-color`, `border-color`).
- **Motion Tokens (`_root.css`):**
  - `--duration-quick: 150ms` (modal/dropdown close, text swap, tooltip)
  - `--duration-fast: 250ms` (modal/dropdown open, sliding tabs, icon swap)
  - `--duration-medium: 350ms` (toast close, panel collapse)
  - `--ease-smooth-out: cubic-bezier(0.22, 1, 0.36, 1)`
- **Adopted Patterns:** Sliding tabs (segmented controls), modal open/close, origin-aware dropdown (filter popovers), toast open/close, soft text swap (chart period/filter totals), shimmer text (AI thinking state), success check (saved confirmation).
- **Accessibility:** Every animation MUST include `@media (prefers-reduced-motion: reduce)` fallbacks.
