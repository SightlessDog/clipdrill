# Clipdrill: marketing plan, first 8 weeks

Status: 2026-11-24. Owner: Elyess Eleuch. This plan works out section 8 of `docs/business-plan.md` for the owner's
limits. It does not replace it.

## Limits the owner set (2026-11-24)

| Limit | Value |
|---|---|
| Measurement | Cookieless analytics. No ad pixels, no cookie banner. The privacy policy changes from "no analytics" to "no tracking cookies, anonymous visit counts" |
| Paid ads | €200 to €300 for one test |
| Owner's time | 2 to 4 hours per week |
| Prices | €29.95 once for learners, €19.99 per month for teachers (since 2026-12-17; the value per customer below uses the old prices) |

## What one customer is worth, and what an ad may cost

At the new prices, after VAT and fees (fees are the same estimate as in business-plan section 5):

| Plan | Net per buyer | Assumed share of buyers |
|---|---|---|
| Monthly, kept about 1.5 months (the course takes a few weekends) | about €12 | 55% |
| Annual | about €40 | 30% |
| Lifetime | about €106 | 15% |
| **Weighted** | **about €35** | |

The shares are a guess. Replace them with the plan mix of the first 50 buyers.

**Rule: one sale from ads may cost €35 at most.** If 0.5% of visitors buy (business-plan section 7), a visitor may
cost €0.18. Search ads for learning software usually cost more than that per click. **Assumption, not checked:** no
cost-per-click data for this niche was found. So the test is not expected to pay for itself. Its job is to measure
the real click price and how many ad visitors start and finish the free lessons.

## Before any money is spent (week 1)

1. **Done 2026-11-24:** Umami Cloud, free Hobby plan, EU data region (chosen over Plausible because it is free).
   About 100,000 events per month and 6 months of retention. Umami's DPA applies by creating the account (umami.is/dpa); no signature.
2. **Done 2026-11-24 (`src/analytics.ts`):** page views use the route without beat data or class codes.
   *Lesson 1 started* counts the first drum launch by the learner. *Step shown* records a demonstration.
   *Lesson 1 finished* and *Module 02 finished* require learner credit for all steps. *Pricing seen* fires when
   the plan cards enter the viewport, including on locked lessons. *Checkout started* and *Purchase* track
   the payment flow. Campaign tags stay on the first page view. Start a new baseline after this change.
3. **Me:** change the privacy policy in all three languages and add the processor to `docs/legal-review.md`.
   The site states nothing it does not do.
4. **Two weeks of numbers without ads.** They are the baseline that the ad test is compared against.

## Paid test: Google Search, weeks 3 to 6, €250

Why Search: a person who types "learn Ableton Live" already wants what Clipdrill sells. Social ads interrupt people
who did not ask, and most of them are on a phone, where the simulator does not work (it needs a keyboard).

- **Desktop only.** Set the phone and tablet bid adjustment to -100%. A phone visitor cannot do a lesson.
- **Landing page:** the first free lesson, not the home page. Final URL:
  `https://clipdrill.app/?utm_source=google&utm_medium=cpc&utm_campaign=search-test#/lesson/launch`
  (the query string must come before the `#`).
- **Keywords**, exact and phrase match, in English and German: learn ableton live, ableton course, ableton for
  beginners, ableton tutorial beginner, ableton lernen, ableton kurs. No broad match: it spends the budget on
  unrelated searches.
- **Budget:** about €9 per day for 4 weeks. Stop at €250.
- **Ad text:** "Learn Live by doing. Free drills in your browser, checked step by step." Use "Ableton Live" only to
  say what the course teaches, as on the site. Google may limit trademark terms in ad text; if an ad is refused,
  drop the name from the text and keep it in the keywords.

**How to read the result.** €250 buys a few hundred clicks at most, which is too few to measure the cost per sale.
Judge it on the steps before the sale:

| Result after €250 | Decision |
|---|---|
| Fewer than 30% of ad visitors start lesson 1 | The landing page loses them. Fix the page, not the ad |
| 30% or more start lesson 1, but almost none finish module 02 | The free course loses them. Fix the lessons |
| Cost per finished module 02 is under €5, and at least one sale | Run a second month at the same budget |
| Cost per click is over €1 | Search ads do not fit the price. Stop, and put the time into the free channels |

## Free channels, 2 to 4 hours per week

| Each week | Time | What |
|---|---|---|
| One short video | 1 hour | A 20 to 40 second screen recording of one drill or the daily beat, with sound. Post the same file to YouTube Shorts, Instagram Reels and TikTok. Link to the daily beat: it works on a phone |
| One community answer | 30 minutes | On r/ableton or r/edmproduction, answer a beginner's question and link the free drill that teaches it. No sign-up on the link. Never a plain advert |
| Five teacher e-mails | 1 hour | Toward the 20 pilot teachers of business-plan section 8.2: private tutors and music schools first, UK and US before German state schools |
| Read the numbers | 30 minutes | Visitors per source, lesson 1 starts, module 02 finishes, sales |

**Once, in week 2:** one launch post on Hacker News ("Show HN: a browser simulator that teaches a DAW by doing") and
r/SideProject. Builders read these sites, and they share tools. Do it after analytics is live, so the spike is
measured.

## Not in these 8 weeks

- **Meta, TikTok and Reddit ads.** Mostly phone traffic, and without a pixel they can optimise only for clicks.
- **Creator affiliate deals.** At about €35 per customer, 30% is about €10 per sale. That is too small to interest a
  creator before there is proof that the course sells.
- **Search pages for each skill.** This is the channel the model product grew on (business-plan section 8.1), but it
  needs real URLs and server-rendered pages first. That is a build task for me, not owner time. Decide after week 8
  whether it comes next.

## Week 8 review

Compare the channels by cost (money and hours) per finished module 02 and per sale. Keep the best one and stop the
worst one. Record the result as a dated decision in `docs/identity.md`.
