# Clipdrill business plan

Status: draft 1, 2026-11-16. Owner: Elyess Eleuch. This is a working spec: it states decisions, the reasons, and what would change them.

Facts carry a source number, listed at the end. Everything marked **Assumption** is my estimate and must be replaced by measured numbers after launch.

## 1. Summary

Clipdrill teaches Ableton Live through short drills in a browser simulator that checks each step. It sells subscriptions to individual learners and a classroom plan to music teachers.

The plan in five lines:

1. **Fix the brand risk first.** Ableton's guidelines forbid imitating its user interface and using "Ableton" in a product name. Today the simulator is styled after Live, and the certificate name starts with "Ableton Live". Section 3 has the steps. Do them before any marketing spend.
2. **Sell to individuals first, in EUR:** €19.99 monthly, €59.99 annual, €199 lifetime, VAT included.
3. **Sell to teachers second:** one flat plan, €129 per teacher per year, up to 60 students.
4. **Grow through search and free drills**, the way the model product did, plus teachers and tutorial creators as partners. No paid ads at the start.
5. **Costs are small.** One-time costs of about €2,000 are paid back by roughly 26 customers. The business reaches €1,000 profit per month at about 13 new customers per month.

The two risks that can end the business are the brand risk and Ableton's own free interactive lessons (section 4). Neither is under our control, so the plan keeps spending low until both are tested.

## 2. Product and customers

**What exists today (version 0.2.0, live at clipdrill-e36a2.web.app):**

- 27 lessons with 94 checked steps in 9 modules: transport, clips, beats, MIDI editing, mixing, effects, music basics, ear training, capstone.
- English, Spanish and German, with voice-over.
- "Show me the solution" for learners who are stuck.
- Classroom mode: class code, live progress of each student, watch a student's simulator, take control, present.
- Certificate after the last lesson.

**Customer groups:**

| Group | Problem | Why Clipdrill | How they pay |
|---|---|---|---|
| Beginners who own or plan to buy Live | Video courses are passive; they forget the moves | Do each move, get a check, repeat | Individual plan |
| Self-taught producers with gaps | They cannot hear or name what they do | Ear training and music basics inside the tool | Individual plan |
| Music teachers (school, music school, private) | 25 students, one teacher, no view of who is stuck | Dashboard, watch, take control, no student accounts | Teacher plan |
| German and Spanish speakers | Most material is English video | Full course in their language | Individual plan |

**What Clipdrill is not:** a DAW, a replacement for Live, or a video library. A learner still needs Live to make music. That is a selling point to Ableton-friendly partners and a limit on what people will pay.

## 3. Brand and legal risk: do this first

Ableton's published brand guidelines say, for commercial websites [1]:

- Do not use the Ableton brand "as part of the product or company name".
- Do not use "Ableton" in a domain. "Live" is allowed with a disclaimer.
- "Don't imitate the distinctive Ableton packaging, typefaces and other visual assets (incl. user interface, graphics, graphic symbols)."
- Training offers may name the products they teach, less prominently than their own name, with a disclaimer that the offer is not authorized, sponsored or approved by Ableton AG.

Where Clipdrill stands against that:

| Point | Today | Verdict |
|---|---|---|
| Product name "Clipdrill" | No Ableton mark | Good |
| Disclaimer in the footer | Present | Good; check the exact wording against [1] |
| Certificate "Ableton Live Fundamentals (Clipdrill)" | Ableton mark leads the name | Change |
| Simulator styled close to Live | Built on purpose to look like Live | **Main risk** |
| Hero text "Interactive Ableton Live course" | Referential use in a training offer | Probably allowed; keep it less prominent than "Clipdrill" |

No case of Ableton acting against a training product or clone was found [1]. That is absence of evidence, not permission. Ableton is a German company and so is the seller, so a warning letter is cheap for them to send.

**Steps, in order:**

1. **Rename the certificate** to "Clipdrill: Live Fundamentals" or "Clipdrill Fundamentals for Ableton Live". Small change, removes the clearest breach.
2. **Write to Ableton** (iprights@ableton.com is the address the guidelines give for other cases [1]). Describe the product, send the link, and ask whether a training simulator that follows Live's layout is acceptable, and under what conditions. An answer in writing is worth more than any lawyer's guess.
3. **Have a fallback design ready.** If Ableton objects, restyle the simulator: own colours, own typeface, own control shapes, same workflow and shortcuts. The lessons teach where things are and which keys to press; that survives a restyle. Estimate the work before the letter goes out, so the answer can be acted on in days.
4. **One hour with a trademark lawyer** before paid marketing, with the guidelines and Ableton's answer in hand.

This conflicts with the earlier product rule "the simulator must look and behave like Live". Behaviour is safe to copy; look is the risk. The rule should become: **match Live's behaviour exactly, keep the look our own unless Ableton agrees.**

## 4. Market and competition

**Size signals (weak data, stated as such):**

- About 1.5 million Live users including Lite, from an undated article, not from Ableton [2]. No official number exists.
- Live is the most used DAW in a 2024 academic survey of 613 producers [3].
- One Coursera course on Live shows about 92,000 enrolments; the largest Udemy courses show 6,000 to 15,000 students each [4]. Demand for learning Live is proven; price points on Udemy are low.
- Market-research totals for "online music education" range from USD 1.8 to 4.3 billion and come from paid report vendors. They do not help with planning. Ignore them.

**Competitors:**

| Product | Format | Price | Difference to Clipdrill |
|---|---|---|---|
| Video courses (Udemy, Skillshare, Producertech, Groove3, Sonic Academy, EDMProd) | Video | about $10 to $15 per month, or $24 to $197 per course [5] | Passive. No check of what the learner does |
| Berklee Online, Point Blank | Tutor-led | $1,575 for 12 weeks at Berklee [6] | Premium, slow, human feedback |
| Syntorial | Interactive, synthesis only | about $130 once [7] | Proves people pay for interactive training in this niche |
| Melodics | Interactive, pads and keys | $10.99 to $14.99 per month [8] | Instrument skill, not the DAW. Ableton invested in it in 2017 [9] |
| Ableton Learning Music, Learning Synths | Interactive, free | Free [10] | Music basics, not how to operate Live |
| **Ableton Learn** (learn.ableton.com) | Interactive lessons in simplified Live views, free, mobile-first | Free; soft launch reported July 2026 [11] | **Direct overlap.** Ableton itself now teaches Live interactively |

No third-party browser simulator or drill trainer for Live was found [12].

**What Ableton Learn means.** One source reports it [11]; verify by using it for an hour before deciding anything. If it is what the report says, Ableton will own "first contact with Live" for free. Clipdrill then cannot win as "the interactive way to start". It can win on what a free vendor tutorial does not do:

- **Drills to fluency**, not a tour: repetition, shortcuts under time pressure, checks that refuse the wrong technique.
- **Ear training and music basics** tied to the tool.
- **The classroom tools**: nobody else gives a teacher a live view of 25 simulators.
- **German and Spanish** with voice.
- **A certificate** for the learner's profile.

If, after trying Ableton Learn, these do not look like enough to pay for, the classroom product is the stronger half of the business and should lead.

## 5. Business model and pricing

### Individuals

| Plan | Price, VAT included | Net at 19% VAT | Stripe fees [13] | Left per sale |
|---|---|---|---|---|
| Monthly | €19.99 | €16.80 | about €0.70 | €16.10 per month |
| Annual | €59.99 | €50.41 | about €1.60 | €48.80 |
| Lifetime | €199 | €167.23 | about €3.25 | €164.00 |

- Same numbers as the model product [14], in EUR. German consumer law expects final prices; Stripe Tax handles the VAT rate per EU country.
- Modules 01 and 02 stay free with no sign-up. This is the marketing engine, not a cost.
- 100% refund on request, as the model product offers [14]. Stripe keeps its fee on a refund.
- Buying needs an account (Google or e-mail link), so the purchase follows the learner to another device. Learning for free needs none.

### Teachers

**Decision: one flat plan. €129 per teacher per year, net of VAT, up to 60 students across all classes. Students in a paid teacher's class get every lesson.**

Reasons:

- It sits inside what schools already pay for classroom music tools: Flat for Education $99 per year plus $6 per student, Soundtrap about $8 to $10 per student per year, Musical Futures £99 per year, SoundGym $142 per licence [15]. A class of 25 on Soundtrap costs about $200 to $250.
- 60 students matches Ableton's own free school licence, which covers 60 computers [16].
- A flat price needs no seat counting, and a teacher can pay it from a small budget without a purchasing process.
- Per-seat billing can come later for whole schools, by quote.

**Launch offer:** the first 20 teachers get one year free in exchange for one lesson with a real class, a short written quote, and, for schools, a link from the school site. The model product grew on exactly that trade [17].

Two free competitors limit the price: BandLab for Education is free, and Ableton gives schools Live Intro for free [16]. Clipdrill is not a DAW, so it complements both. The pitch to a teacher is "your students learn the tool in three lessons, and you see who is stuck".

### Later, not now

- School and district licences by quote.
- Gift cards and team plans.
- A second course (for example mixing, or Live performance) sold to the existing base.

## 6. Unit economics

**Costs** (measured or quoted earlier in this project):

| Item | Cost |
|---|---|
| Firebase at launch | €0 per month |
| Firebase at 100 class sessions and 10,000 lesson visits per day | about €50 to €300 per month, estimate |
| Domain | €10 to €20 per year |
| Voice-over (ElevenLabs Starter) | only in months with new audio |
| Legal texts by generator | low yearly fee |
| Lawyer: school contract, privacy check, one trademark hour | about €1,000 to €3,000 once, rough guess |
| Owner's time | not counted |

**Value of one new individual customer. Assumption:** plan mix 20% monthly, 55% annual, 25% lifetime; a monthly customer stays 3 months (about 30% of app subscribers cancel in month one [18]); no renewals counted.

- Monthly: 3 × €16.10 = €48
- Annual: €48.80
- Lifetime: €164
- Weighted: 0.20 × 48 + 0.55 × 48.80 + 0.25 × 164 = **about €77 per new customer, first year**

Renewals of annual plans come on top in year two and are not in this number.

**Break-even:** €2,000 of one-time costs ÷ €77 = 26 customers.

## 7. Revenue scenarios

**Assumption:** share of visitors who buy. The model product reports about 50,000 visitors and about 2,500 paying subscribers in one secondary source, and its own figures conflict [17], so no reliable rate exists. Freemium products in education convert around 2.6% of *registered* users in one vendor data set [19]; per *visitor* the rate is lower. I use 0.3% to 0.8%.

| Scenario | Visitors per month | Buy | New customers per month | Revenue per month, individuals | Teachers on plan | Revenue per month, teachers | Total per month |
|---|---|---|---|---|---|---|---|
| Slow | 2,000 | 0.3% | 6 | €460 | 10 | €108 | about €570 |
| Base | 10,000 | 0.5% | 50 | €3,850 | 60 | €645 | about €4,500 |
| Good | 30,000 | 0.8% | 240 | €18,500 | 250 | €2,690 | about €21,000 |

Infrastructure stays under €300 per month in every row. The model product is reported at $4,000 to $35,000 per month after four to six years, by one person [17]. The base row is a realistic target for the end of year one only if search traffic grows as planned; the slow row is what happens without marketing.

**What to measure from day one,** to replace the assumptions: visitors, started first lesson, finished module 02, saw the paywall, bought, refund rate, plan mix, teacher sign-ups, classes with more than five students.

## 8. Marketing plan

Order is by cost and by evidence. The first three need time, not money.

### 8.1 Search: one page per skill (the proven channel)

The model product grew mainly on articles for single Excel functions, each ending in a free exercise [17]. The same shape fits here:

- One page per task a beginner searches for: "how to duplicate a clip in Ableton Live", "Ableton piano roll shortcuts", "what is a backbeat", "sidechain compression explained".
- Each page has a short answer, then **the matching drill embedded and playable without sign-up**. A video tutorial cannot do that.
- 27 lessons with 94 steps already give material for 60 or more pages. Write them in English first, then German and Spanish, where competition is thinner. **Assumption:** thinner competition in those languages is likely but not checked.
- Technical need: the site uses hash routes today. Search pages need real URLs and server-rendered text. This is a build task before any content work.

### 8.2 Teachers: free year for a pilot and a link

- 20 pilot teachers, as in section 5. Sources: music teacher associations, the teachers' own social groups, music schools, and Ableton Certified Trainers (more than 390 in 53 countries [20]) who teach beginners.
- Each pilot gives a quote, a case story, and for schools a backlink, which feeds 8.1.
- UK and US are easier first markets than German state schools: in Germany the school authority, not the teacher, usually buys, and needs a data processing agreement first [21]. Private music schools and private tutors in Germany can buy at once.
- Curricula give a hook: UK BTEC and A-level Music Technology are built on DAW work [22].

### 8.3 Creators: affiliate links

- Tutorial channels reach the exact audience: You Suck at Producing about 370,000 subscribers, EDM Tips 308,000, Production Music Live 174,000, Seed to Stage 114,000 [23].
- Usual commission in this niche is 15% to 20% [24]. Offer **30% of the first payment**, plus free access for the creator's audience to a drill that matches a video. Cost only on a sale.
- Start with small channels (5,000 to 50,000 subscribers) and German or Spanish ones. They answer e-mail.

### 8.4 Communities

- r/ableton has about 220,000 members and a Discord with about 11,000; r/WeAreTheMusicMakers about 900,000 [25].
- These groups punish advertising. Post drills that answer a question someone asked, as a free link with no sign-up. One useful answer per week beats one launch post.
- A launch post belongs on Product Hunt, Hacker News ("Show HN: I built a browser simulator to learn a DAW") and r/SideProject, where builders are the audience.

### 8.5 Own channels

- Short screen recordings of one drill each, 20 to 40 seconds, for YouTube Shorts, Instagram and TikTok. The product is visual and makes sound; that is free content.
- E-mail: offer "save your progress" after module 02. Course launches convert about 1% to 2% of a list by common report [26], so the list matters only when it is large. Start collecting on day one.

### 8.6 Not at the start

- **Paid ads.** No cost-per-click data was found for this niche, and at €77 per customer the margin for error is small. Test with €200 only after the funnel numbers from section 7 exist.
- **Marketplaces** (Udemy and similar). They set the price and own the customer.

## 9. First 90 days

| Weeks | Product and legal | Marketing |
|---|---|---|
| 1 to 2 | Rename certificate. Write to Ableton. Try Ableton Learn. Estimate the restyle. Domain. Impressum, privacy policy, terms. | List 50 teachers and 30 small creators. |
| 3 to 5 | Accounts for buyers, Stripe checkout, server-side entitlement, teacher plan. App Check on. Analytics for the funnel in section 7, without cookies if possible. | First 5 pilot teachers. One real class each. |
| 6 to 8 | Real URLs and server-rendered pages for search. Fix what the pilots found. | First 15 skill pages in English. Short videos from the same drills. |
| 9 to 12 | Restyle if Ableton asks for it. Second language for skill pages. | Public launch posts. Affiliate offer to creators. Pilot quotes on the site. |

Stripe comes in weeks 3 to 5, after the brand steps, because a product that must be renamed or restyled should not collect subscriptions first.

## 10. Decisions and stop rules

**Decisions this plan makes** (change them here, then in the product):

1. Currency EUR, prices €19.99 / €59.99 / €199, VAT included.
2. Teacher plan flat, €129 per year net, 60 students. First 20 teachers free for one year.
3. Individuals before schools; UK, US and private tutors before German state schools.
4. Search pages, teachers and creators before ads.
5. Simulator: copy Live's behaviour; keep the look our own unless Ableton agrees in writing.

**Stop or change course if:**

- Ableton objects and the restyled product no longer teaches the real workflow.
- Ableton Learn covers drills, ear training and classrooms for free.
- After 6 months with search pages live: fewer than 3,000 visitors per month, or fewer than 0.2% of visitors buy.
- Fewer than 5 of the 20 pilot teachers use it a second time.

## 11. Open questions for the owner

1. Do you agree with the five decisions in section 10?
2. Will you send the letter to Ableton, or should a lawyer send it?
3. Which domain? It must not contain "Ableton" [1].
4. How many hours per week go into this? The base scenario needs steady content work; the product alone will not bring visitors.
5. Is there a budget for the lawyer and for a restyle, if needed?

## Sources

All seen 2026-11-16 unless a date is given. "Snippet" means the page could not be opened and the figure comes from a search summary: treat it as unconfirmed.

1. Ableton branding and trademark guidelines: https://www.ableton.com/en/legal/branding-trademark-guidelines/ ; trademark list: https://www.ableton.com/en/legal/trademark-list/
2. Audiofanzine, undated, not attributed to Ableton: https://en.audiofanzine.com/everything/editorial/articles/pushing-the-envelope.html
3. University of Milan survey, SMC 2025 paper, 613 responses, 57.6% from Italy: https://avanzini.di.unimi.it/downloads/publications/avanzini_smc25.pdf
4. Coursera (snippet): https://www.coursera.org/learn/ableton-live ; Udemy (snippet): https://www.udemy.com/course/ableton-live-course/
5. Groove3 (snippet), Sonic Academy (forum post), Producertech (reseller), EDMProd (snippet), ADSR: see the research notes; none are official price pages except ADSR.
6. Berklee Online: https://online.berklee.edu/courses/ableton-live-fundamentals
7. Syntorial, price from a third-party tracker: https://www.syntorial.com/
8. Melodics, price from a third-party monitor dated 2026-08-18: https://visualping.io/pages/melodics-pricing-alerts-4896311
9. The Spinoff, 2019: https://thespinoff.co.nz/business/04-05-2019/melodics-is-the-duolingo-of-learning-to-play-music
10. https://learningmusic.ableton.com/ and https://learningsynths.ableton.com/
11. CDM, report of the Ableton Learn soft launch on 7 July 2026, single source: https://cdm.link/ableton-learn/
12. Two web searches for a third-party in-browser Live trainer returned none. Weak evidence.
13. Stripe Germany pricing: https://stripe.com/de/pricing (1.5% + €0.25 for EEA cards; Billing 0.7%; Tax 0.5%)
14. Excel Exercises pricing and refund promise: https://excelexercises.com/premium.html
15. Flat for Education (snippet): https://flat.io/edu/teacher-plan ; Soundtrap (snippet): https://edu.soundtrap.com/soundtrap-for-education-admin-approval/ ; Musical Futures (snippet): https://www.musicalfuturesonline.org/plans/ ; SoundGym: https://www.soundgym.co/site/education
16. Ableton Live Intro for schools: https://www.ableton.com/en/classroom/live-intro/ ; BandLab for Education: https://edu.bandlab.com/
17. Starter Story interview, 24 Dec 2024 (revenue figures conflict inside the page): https://www.starterstory.com/stories/excel-exercises-fun-hands-on-excel-practice-problems ; secondary article, 2 Nov 2026: https://www.stork.ai/blog/the-30k-excel-side-project-that-runs-itself
18. RevenueCat 2025 report, via press: https://www.techrepublic.com/article/news-apps-revenue-developers/
19. First Page Sage data via Userpilot, vendor data, weak: https://userpilot.com/blog/freemium-saas/
20. Ableton Certified Training: https://www.ableton.com/en/certified-training/
21. Bezirksregierung Münster guide for schools: https://www.bezreg-muenster.de/system/files/media/document/file/46_digitale_bildung_leitfaden_schule-datenschutzkonform-aufstellen.pdf
22. Pearson BTEC Nationals Music Technology: https://qualifications.pearson.com/en/qualifications/btec-nationals/music-technology-2016.html
23. Third-party YouTube trackers, 2024 to 2025: https://www.edmprod.com/ableton-tutorials/
24. Loopmasters affiliate rates: https://help.loopmasters.com/hc/en-us/articles/27012737877532-Commission-rates-and-payout
25. Third-party roundup, 2026: https://painonsocial.com/subreddits/music-producers ; https://discord.com/servers/r-ableton-393445387857428482
26. Kajabi blog, no primary data set: https://www.kajabi.com/blog/why-most-online-courses-never-sell

**Not verified:** any official Ableton user count; official prices for Melodics, Soundtrap, Skillshare, Udemy; cost per click for "learn ableton"; entry numbers for UK Music Technology courses; how each German state lists school software; whether German and Spanish search competition is thinner.
