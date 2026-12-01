# 1. Product Summary

**Goal:** help people find where to live next by turning open data into a map that answers "which areas suit _me_?", then keep them informed about what's happening around their home once they've moved.

The product has **two parts**, sold as two plans with the same tiers, plus a discounted bundle (§9.1):

| Part (working name, D18) | Question it answers | Who it's for |
|---|---|---|
| **Find** | "Which areas suit me?" | People choosing where to move |
| **My Home** | "What's going on around my home?" | People who've moved, homeowners, renters, landlords |

Between the two, Find's **moving plan** (§1.3) takes users from an accepted offer to picking up the keys. Their new property then becomes their saved home in My Home.

## 1.1 Find

**Core loop:**

1. **Start from a profile** (optional): a named set of priorities, so the map is useful straight away (§6.2).
1. **Set criteria.** Hard filters (e.g. not in a flood zone, semis under £500k) plus importance sliders (schools, safety, green space, amenities, transport).
2. **See a colour-graded match map.** Every area is shaded by how well it matches.
3. **Tap an area.** See why it scored that way, recent sales and key facts.
4. **Keep a shortlist** of areas and plots, with notes, in the browser.
5. **Download a report** for an area, street or property.

**Target users:** home buyers and renters comparing unfamiliar areas, especially people relocating, upsizing or moving for schools.

## 1.2 My Home

**Why:** without it, the product stops being useful once someone has moved, so subscriptions end at the move. My Home gives people a reason to stay, and mostly reuses data the ETL already loads.

**Core loop:**

1. **Save a home** from a property report, a plot or an address search ("this is my home"), and say how you relate to it: **I own it, I rent it, I'm the landlord, or I'm keeping an eye on it**. The dashboard shows the cards that fit (§6.5). Free users save one home in their browser only; paid users save homes to their account.
2. **See the home dashboard.** What's changed nearby, with anything new since the last visit highlighted:
   - recent sales, the local price trend, the recorded-crime trend, school inspections and local designations
   - a link to the council's planning site
   - later: live flood warnings, new food businesses, the home's own EPC and more (§3.1).
3. **Keep track of the home's admin.** **Home trackers** cover renewals and dates that matter: mortgage, insurance, boiler service, the EPC and so on.
   - There's a predefined list of tracker types, and users can add **custom trackers** of their own.
   - Each tracker has a due date, can repeat (e.g. yearly), and can be ticked off as done, which rolls it forward.
   - Free users keep trackers in their browser; paid users get them on the account, with email reminders.
4. **Get told when something changes** (paid): a monthly digest, instant alerts and tracker reminders, all also kept in an in-app list.
5. **Thinking of moving again?** "Areas like mine" opens Find with criteria based on the home's own area (§6.5). This closes the loop between the two parts.

**Target users:** recent movers, longer-term homeowners and renters, landlords with a few properties, and people keeping an eye on a relative's home.

**Data:** priority is the v1 datasets plus the HM Land Registry UK House Price Index (§2). Further easy datasets follow in v1.5; harder ones are later (§3).

**Timing:** a barebones preview in Stage 0 to show the concept (§11.7), with the bulk built in Stage 1 (phase 10, §12.3).

## 1.3 Moving plan (part of Find)

**Why:** between "I've found the place" and "I live here" there are weeks of tasks, and most people track them in notes and emails. A moving plan keeps users in the product during the move, and hands them over to My Home at the end.

**What it is:** a checklist and timeline for one move, built from a template and fully editable.
- **Templates:** buying, selling and renting. A user who is selling and buying at the same time can link two plans so they share the same exchange and completion dates.
- **Key dates drive the timeline.** The user enters the key dates as they become known (e.g. offer accepted, exchange, completion, or the move-in date for a rental). Each task is placed relative to one of them, e.g. "book removals: 2 weeks before completion". Due dates update when a key date moves, and the user can override any of them.
- **Example tasks, buying** (our own wording; the full lists live in `moving.yaml`, §4):
  - **Before an offer:** agreement in principle; area research (with Find).
  - **Offer accepted:** instruct a conveyancer; mortgage application; choose and book a survey.
  - **Before exchange:** mortgage offer received; survey results reviewed; buildings insurance from exchange; deposit ready.
  - **Exchange to completion:** book removals; give notice if renting; redirect post; set up energy, water, broadband and council tax.
  - **Completion day:** pick up the keys; take meter readings.
  - **After the move:** update your address with your GP, the DVLA, your bank and the electoral roll; check the Land Registry title is updated.
- Users can **add custom tasks**, edit or remove any task, add a short note, and tick tasks off.
- **The handover to My Home.** When completion (or the move-in date) is ticked off:
  - The property becomes a saved home, with `moved_in_on` set and the relationship (own / rent) taken from the plan.
  - A few home trackers are suggested to start with, e.g. buildings insurance renewal a year after exchange, and the fixed-rate end date if the user enters it.
  - Users without My Home are offered it, or the bundle (§9.1).
- **It's general information, not legal or financial advice.** Templates don't name or recommend providers (D24). Each template records when it was last reviewed, and the content review is open decision D25.

**Tiers:** Free keeps one plan in the browser, with no reminders. Starter and Premium keep plans on the account and send email reminders for due tasks (§9.1).

## 1.4 Both parts

**Platforms:** mobile-first web app, released as a PWA, then wrapped with Capacitor for the App Store and Play Store (see §8).

**Pricing:** two plans, **Find** and **My Home**, each with Free (no account, no running cost to us), Starter and Premium (account required) tiers, plus a **bundle** of both at the same tier with a discount. Features are assigned to plans and tiers in config, not code (see §9).

**Delivery:** Stage 0 is a free-tier prototype for about 5 testers, used to secure funding. Stage 1 is the public launch. Same architecture, scaled up by configuration and plan upgrades (see §11).

**v1 scope:** England only.

**v1 non-goals:**

- Wales, Scotland and Northern Ireland
- Property listings
- Planning applications and development plans
- Commute-time isochrones
- Property valuations. My Home's value tracker is an index-based estimate, clearly labelled, never an automated valuation (§6.5)

These are on the roadmap (§3).

**Principles:**

- **Easy data first.** v1 uses only free, openly licensed bulk downloads with no approval process.
- **Explainable scores.** Every colour and grade can be traced back to the numbers behind it.
- **No protected characteristics as criteria.** Users can never search, filter or score areas by ethnicity, religion or country of birth. See §6.4.
