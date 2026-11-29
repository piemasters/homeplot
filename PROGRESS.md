# Progress

Phases and their checks are in [§12](docs/blueprint/12-build-plan.md). Open decisions are in [§16](docs/blueprint/16-open-decisions.md).

## Phase 0: prepare and de-risk

### 0a. Repo hygiene
- [x] `.gitignore` covers secrets, data, reference material and build output
- [x] `LICENSE` (all rights reserved, D15)
- [x] `README.md`
- [x] Secret scanning with push protection
- [x] Dependabot alerts and security updates
- [x] Branch protection on `main`: pull request required, no force-push, no deletion
- [x] Squash merge only; branches deleted after merge
- [ ] Require CI to pass on `main` (once CI exists, phase 1b)

### 0b. Experiments
- [ ] E1: distance filter on area shapes
- [ ] E2: colouring speed on a phone
- [ ] E3: `.pmtiles` read from R2
- [ ] E4: coverage area fits in 400 MB
- [ ] E5: INSPIRE plot tile size
- [ ] E6: Ofsted report-card data
- [ ] E7: Next.js on Netlify free

### 0c. Design
- [ ] Mobile wireframes and brand basics recorded in §18

## Decisions

| Date | Decision |
|---|---|
| 2026-11-28 | D15: code licence is all rights reserved |
| 2026-11-28 | D16: investor demo target is 1 February 2027, at about 15 hours a week |
| 2026-11-28 | D17: repo goes private after the demo or after significant progress |
| 2026-11-28 | The product name is set in one place, as it is likely to change (D1) |
| 2026-11-29 | Working name is WhereRoost; final name and domain still open (D1) |

## Risks

- **Demo date.** 15 hours a week to 1 February 2027 is about 140 hours, or 3.5–4.5 focused weeks. §12.2 estimates Stage 0 at 10.5–13.5 focused weeks. Scope or date needs to change (see D16).
