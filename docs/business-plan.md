# Clipdrill business plan

Status: draft 2, 2026-11-17 (draft 1: 2026-11-16). Owner: Elyess Eleuch. This is a working spec: it states decisions, the reasons, and what would change them.

Facts carry a source number, listed at the end. Product facts come from the repository on 2026-11-17. Everything marked **Assumption** is my estimate and must be replaced by measured numbers after launch.

## 1. Summary

Clipdrill teaches Ableton Live through short drills in a browser simulator that checks each step. It sells subscriptions to individual learners. A classroom mode for music teachers runs as a free beta.

The plan in six lines:

1. **The brand steps are done.** The simulator has its own look and the certificate carries no Ableton mark. What remains is the referential use of "Ableton Live" in the copy, and one hour with a trademark lawyer (section 3).
2. **Sell to individuals first, in EUR:** €19.99 monthly, €59.99 annual, €129 lifetime (lowered from €199 on 2026-11-17, section 6.1), VAT included. Payments are built and not yet live.
3. **Teachers second.** Classroom mode stays a free beta. A flat plan of €129 per teacher per year is a proposal and is not built.
4. **Grow through search and free drills**, the way the model product did, plus teachers and tutorial creators as partners. No paid ads at the start.
5. **Costs are small, and so is the course.** The course holds about 3 to 4 hours of drills. A cautious value per customer is about €41, not €63 (section 6.1). One-time costs of about €2,000 are then paid back by about 49 customers.
6. **Nothing is measured yet.** The site has no analytics and no error reporting. Both need the owner's choice of service (section 7).

The risk that can end the business is Ableton's own free interactive lessons (section 4). Nobody has tried them yet. The brand risk is smaller than in draft 1 and is not zero.

## 2. Product and customers

**What exists today (version 0.4.0, domain clipdrill.app):**

- 41 lessons with 162 checked drills in 9 modules: first sounds, clips, beats, bass and harmony, music basics, mixing, effects, arrangement, capstone. Six lessons (modules 01 and 02) are free with no sign-up.
- The simulator covers Session View, MIDI editing, mixer, five audio effects, sidechain, Arrangement View, automation, up to 8 tracks and export to WAV.
- The Studio: the simulator as a free tool with no lesson around it.
- The set check: it reads a set made in the Clipdrill simulator (arrangement, notes, devices, faders), names the next fix and links the lesson. It has 11 fixed rules. **It does not read Live projects and it does not listen to audio.** Free users see the first finding, Pro users see all.
- A capstone that ends in an exported song, and a speed run for finished lessons.
- English, Spanish and German. Voice-over exists for the first 27 lessons only. Spanish and German have not been reviewed by a native speaker.
- "Show me the solution" for learners who are stuck.
- Classroom mode: class code, live progress of each student, watch a student's simulator, take control, present. Teachers save sets to their account.
- Certificate of completion, "Clipdrill Music Production Fundamentals". It is a printable page. It is not verified by a server, so it is a keepsake and not a credential.
- Accounts (Google or e-mail link), a pricing page, an account page, legal pages and a cancellation page. Payments are built against a Stripe sandbox and are switched off on the live site.

**What is missing for a sale** is in section 9.

**Customer groups:**

| Group | Problem | Why Clipdrill | How they pay |
|---|---|---|---|
| Beginners who own or plan to buy Live | Video courses are passive; they forget the moves | Do each move, get a check, repeat | Individual plan |
| Self-taught producers with gaps | They cannot hear or name what they do | Ear training and music basics inside the tool | Individual plan |
| Music teachers (school, music school, private) | 25 students, one teacher, no view of who is stuck | Dashboard, watch, take control, no student accounts | Free beta today; teacher plan is a proposal |
| German and Spanish speakers | Most material is English video | Full course in their language | Individual plan |

**Positioning. Decision: one promise, for the beginner: "learn Live by doing".** The 41 lessons deliver that promise today. The set check and the finish-a-song capstone are the last part of the course: the learner uses what the drills taught on a song of their own. They are not a second product for producers who already know Live.

Reason: a producer who is "stuck in the 8-bar loop" has a Live project. The set check cannot open it. A page that says "Clipdrill can see your project" makes that reader expect something the product does not do. Copy about the set check must say "your set in the Clipdrill Studio".

**What Clipdrill is not:** a replacement for Live, or a video library. The Studio makes sound and exports a WAV, but it has synthesized sounds, no audio clips and no plug-ins. A learner still needs Live to make releasable music. That is a selling point to Ableton-friendly partners and a limit on what people will pay.

## 3. Brand and legal risk

Ableton's published brand guidelines say, for commercial websites [1]:

- Do not use the Ableton brand "as part of the product or company name".
- Do not use "Ableton" in a domain. "Live" is allowed with a disclaimer.
- "Don't imitate the distinctive Ableton packaging, typefaces and other visual assets (incl. user interface, graphics, graphic symbols)."
- Training offers may name the products they teach, less prominently than their own name, with a disclaimer that the offer is not authorized, sponsored or approved by Ableton AG.

Where Clipdrill stands against that on 2026-11-17:

| Point | State | Verdict |
|---|---|---|
| Product name "Clipdrill", domain clipdrill.app | No Ableton mark | Good |
| Disclaimer in the footer | Present | Good; the lawyer checks the wording against [1] |
| Certificate | Renamed to "Clipdrill Music Production Fundamentals" | Done |
| Look of the simulator | Own colours, typefaces and control shapes since 2026-11-16 | Done |
| Layout and workflow of the simulator | Follow Live on purpose: same views, same shortcuts | Behaviour is what the course teaches. Whether the layout alone counts as imitation is a question for the lawyer |
| Hero tag "Interactive Ableton Live course", headline "Learn Ableton Live by playing it", page title, FAQ | Referential use in a training offer | **Remaining risk.** In the headline the Ableton mark is larger than "Clipdrill" |

**Decision by the owner, 2026-11-16: do not write to Ableton.** The restyle was done instead. The cost of that decision: there is no answer in writing, so the risk is judged by us and by a lawyer, not by Ableton.

No case of Ableton acting against a training product was found [1]. That is absence of evidence, not permission. Ableton is a German company and so is the seller, so a warning letter is cheap for them to send.

**Still open:**

1. **One hour with a trademark lawyer** before any marketing spend. Questions: the headline and page title, the wording "simulator of Live", the layout, and the disclaimer text.
2. **A fallback headline** that names Clipdrill first and Live second, ready to ship in a day if the lawyer or Ableton objects.
3. Keep the product rule: **match Live's behaviour exactly, keep the look our own.**

The other legal texts (withdrawal, cancellation button, seller of record) have their own list in docs/legal-review.md. None of it has been seen by a lawyer.

## 4. Market and competition

**Size signals (weak data, stated as such):**

- About 1.5 million Live users including Lite, from an undated article, not from Ableton [2]. No official number exists.
- Live is the most used DAW in a 2024 academic survey of 613 producers [3].
- One Coursera course on Live shows about 92,000 enrolments; the largest Udemy courses show 6,000 to 15,000 students each [4]. Demand for learning Live is proven; price points on Udemy are low.
- Market-research totals for "online music education" range from USD 1.8 to 4.3 billion and come from paid report vendors. They do not help with planning. Ignore them.

**Competitors:**

| Product | Format | Price | Difference to Clipdrill |
|---|---|---|---|
| Video courses (Udemy, Skillshare, Producertech, Groove3, Sonic Academy, EDMProd) | Video | about $10 to $15 per month, or $24 to $197 per course [5] | Passive. No check of what the learner does. Many hours of material per course |
| Berklee Online, Point Blank | Tutor-led | $1,575 for 12 weeks at Berklee [6] | Premium, slow, human feedback |
| Syntorial | Interactive, synthesis only | about $130 once [7] | Proves people pay for interactive training in this niche |
| Melodics | Interactive, pads and keys | $10.99 to $14.99 per month [8] | Instrument skill, not the DAW. Ableton invested in it in 2017 [9] |
| Ableton Learning Music, Learning Synths | Interactive, free | Free [10] | Music basics, not how to operate Live |
| **Ableton Learn** (learn.ableton.com) | Interactive lessons in simplified Live views, free, mobile-first | Free; soft launch reported July 2026 [11] | **Direct overlap.** Ableton itself now teaches Live interactively |

No third-party browser simulator or drill trainer for Live was found [12].

**What Ableton Learn means.** One source reports it [11]. Draft 1 said: use it for an hour before deciding anything. **That has not been done.** It is the cheapest open task in this plan and it comes before Stripe go-live. If it is what the report says, Ableton will own "first contact with Live" for free. Clipdrill then cannot win as "the interactive way to start". It can win on what a free vendor tutorial does not do:

- **Drills to fluency**, not a tour: repetition, shortcuts under time pressure (speed run), checks that refuse the wrong technique.
- **Ear training and music basics** tied to the tool.
- **From loop to exported song**, with the set check on the learner's own set.
- **The classroom tools**: nobody else gives a teacher a live view of 25 simulators.
- **German and Spanish.**

If, after trying Ableton Learn, these do not look like enough to pay for, the classroom product is the stronger half of the business and should lead.

## 5. Business model and pricing

### Individuals

| Plan | Price, VAT included | Net at 19% VAT | Payment fees [13] | Left per sale |
|---|---|---|---|---|
| Monthly | €19.99 | €16.80 | about €0.70 | €16.10 per month |
| Annual | €59.99 | €50.41 | about €1.60 | €48.80 |
| Lifetime | €129 | €108.40 | about €2.20 | €106.00 |

- **Assumption:** the fee column is from draft 1 and is for a direct Stripe sale [13]. Since 2026-11-17 the seller of record is Link (Stripe Managed Payments). Link sells the access as reseller, issues the invoice and handles the VAT per country. Its fee is higher than the fee in this table and was not looked up. Replace the last two columns with the numbers of the first real payout.
- The owner is a Kleinunternehmer (§ 19 UStG). How the sales to Link count for the turnover limit is open (docs/legal-review.md, point 1). The base scenario in section 7 would pass the limit; ask a tax adviser before that happens.
- Same price numbers as the model product [14], in EUR. The Monthly plan is kept (owner's decision, 2026-11-17).
- Modules 01 and 02 stay free with no sign-up. This is the marketing engine, not a cost.
- **Refund: the legal right of withdrawal, not a 100% promise.** Draft 1 copied the model product's promise [14]; the terms and the FAQ now say something else. With Lifetime the right ends when access starts, because the buyer agrees to that at checkout. A subscriber who withdraws within 14 days gets the payment back minus the days used. A refund on request beyond that is the owner's free choice per case.
- Buying needs an account (Google or e-mail link), so the purchase follows the learner to another device. Progress (XP, finished lessons) is being moved from the browser to the account; until that ships, only the plan follows the learner.
- Learning for free needs no account.

### Teachers

**State today:** classroom mode is a free beta. A class member gets the free modules. A class gets every lesson only when the owner grants it, which is how pilot teachers are served. (Before 2026-11-17 every class member got every lesson, so one Google account was enough to skip the paywall.)

**Proposal, not built and not confirmed by the owner: one flat plan. €129 per teacher per year, net of VAT, up to 60 students across all classes. Students in a paid teacher's class get every lesson.** The pricing page says "per-seat pricing for classes comes later"; change that line when this is decided.

Reasons for a flat plan:

- It sits inside what schools already pay for classroom music tools: Flat for Education $99 per year plus $6 per student, Soundtrap about $8 to $10 per student per year, Musical Futures £99 per year, SoundGym $142 per licence [15]. A class of 25 on Soundtrap costs about $200 to $250.
- 60 students matches Ableton's own free school licence, which covers 60 computers [16].
- A flat price needs no seat counting, and a teacher can pay it from a small budget without a purchasing process.
- Per-seat billing can come later for whole schools, by quote.

**Launch offer:** the first 20 teachers get one year free in exchange for one lesson with a real class, a short written quote, and, for schools, a link from the school site. The model product grew on exactly that trade [17]. The grant by the owner is all the product needs for this; the paid plan can wait for the pilots' answers.

Two free competitors limit the price: BandLab for Education is free, and Ableton gives schools Live Intro for free [16]. The pitch to a teacher is "your students learn the tool in three lessons, and you see who is stuck".

### Later, not now

- School and district licences by quote.
- Gift cards and team plans.
- A second course (for example mixing, or Live performance) sold to the existing base.
- Sample upload for teachers (owner's decision 2026-11-16: a later milestone).

## 6. Unit economics

**Costs** (measured or quoted earlier in this project):

| Item | Cost |
|---|---|
| Firebase at launch | €0 per month |
| Firebase at 100 class sessions and 10,000 lesson visits per day | about €50 to €300 per month, estimate |
| Domain clipdrill.app | €10 to €20 per year |
| Voice-over (ElevenLabs Starter) | only in months with new audio; 12 lessons still have none |
| Analytics and error reporting | not chosen; many services have a free tier, not checked |
| Lawyer: legal texts, school contract, one trademark hour | about €1,000 to €3,000 once, rough guess |
| Owner's time | not counted |

**Value of one new individual customer, draft 1. Assumption:** plan mix 20% monthly, 55% annual, 25% lifetime; a monthly customer stays 3 months (about 30% of app subscribers cancel in month one [18]); no renewals counted.

- Monthly: 3 × €16.10 = €48
- Annual: €48.80
- Lifetime: €106
- Weighted: 0.20 × 48 + 0.55 × 48.80 + 0.25 × 106 = 9.60 + 26.84 + 26.50 = **about €63 per new customer, first year** (€77 at the old €199 lifetime price)

Break-even at that value: €2,000 of one-time costs ÷ €63 = 32 customers.

### 6.1 Price against content

The landing page states the pace: three to six drills per lesson, about five minutes each lesson. 41 lessons × 5 minutes = 205 minutes. With repeats, hints and the capstone that is **about 3 to 4 hours of drills**. The number is not measured: no learner has been timed.

What follows:

- **A monthly buyer can finish in a weekend** and cancel. Three months of payment, as draft 1 assumed, is unlikely.
- **Monthly becomes the rational choice.** €19.99 for a weekend is cheaper than €59.99 for a year of a course that is finished in a weekend. The plan mix will lean monthly.
- **€199 lifetime was hard to defend** next to video courses that sell 10 to 40 hours for $24 to $197 [5]. The price was copied from a product with far more exercises [14].

**Cautious value. Assumption:** plan mix 50% monthly, 35% annual, 15% lifetime; a monthly customer pays once.

- Monthly: 1 × €16.10 = €16.10
- Annual: €48.80
- Lifetime: €106
- Weighted: 0.50 × 16.10 + 0.35 × 48.80 + 0.15 × 106 = 8.05 + 17.08 + 15.90 = **about €41 per new customer**

Break-even: €2,000 ÷ €41 = **49 customers**, not 32. €1,000 profit per month needs 25 new customers per month, not 16. Both values use the fee column of section 5, which is too low under Link.

**Two options:**

1. **More content before more reach.** Keep the prices. Add drills where the course is thin (return tracks, audio clips and warping, sounds and instruments, a second song in another style) until the course is 8 to 10 hours. "Every new module we ship" then means something to a lifetime buyer.
2. **Lower the lifetime price** to about €99 to €129 and keep monthly and annual. **Done 2026-11-17: the owner agreed, and the pricing page says €129.** The Stripe price must be made to match before billing is switched on (docs/stripe-setup.md). Lifetime then costs about two years of annual, which fits a course a learner finishes once.

**Decision: option 2 now, option 1 as the standing work.** A price is a one-line change and can go back up when the course has grown; a buyer who feels overcharged at €199 for a weekend of drills asks for the money back and tells others. €129 is a judgement, not a tested price: time the five test learners (section 9), and let the plan mix of the first 50 buyers settle the monthly question.

Renewals of annual plans come on top in year two and are in neither number. For a course of this size, expect few.

## 7. Revenue scenarios

**Assumption:** share of visitors who buy. The model product reports about 50,000 visitors and about 2,500 paying subscribers in one secondary source, and its own figures conflict [17], so no reliable rate exists. Freemium products in education convert around 2.6% of *registered* users in one vendor data set [19]; per *visitor* the rate is lower. I use 0.3% to 0.8%.

| Scenario | Visitors per month | Buy | New customers per month | Revenue per month, individuals, at €63 | Same at €41 (section 6.1) | Teachers on plan | Revenue per month, teachers | Total per month at €63 |
|---|---|---|---|---|---|---|---|---|
| Slow | 2,000 | 0.3% | 6 | €380 | €250 | 10 | €108 | about €490 |
| Base | 10,000 | 0.5% | 50 | €3,150 | €2,050 | 60 | €645 | about €3,800 |
| Good | 30,000 | 0.8% | 240 | €15,100 | €9,850 | 250 | €2,690 | about €17,800 |

The teacher columns assume the €129 plan, which is not built. Infrastructure stays under €300 per month in every row. The model product is reported at $4,000 to $35,000 per month after four to six years, by one person [17]. The base row is a realistic target for the end of year one only if search traffic grows as planned; the slow row is what happens without marketing. Today the site cannot be found by search at all (section 8.1).

**What to measure,** to replace the assumptions: visitors, started first lesson, finished module 02, saw the paywall, bought, refund rate, plan mix, time to finish the course, teacher sign-ups, classes with more than five students.

**Conflict to resolve first.** Draft 1 said "measure from day one". The live privacy policy says "Clipdrill uses no analytics, no ads and no tracking cookies". Today nothing is measured, and a crash in a learner's browser is invisible. Both statements cannot stay:

- A cookieless analytics service that stores no personal data fits the spirit of the policy, but the sentence "no analytics" must change before the script goes in.
- Error reporting sends technical data from the browser to a processor. It needs a line in the privacy policy and a processor agreement.
- Both are managed services. **The owner chooses the services and creates the accounts**; nothing is built before that.

Until then, the only numbers are Stripe's (buyers, plan mix, refunds) and Firebase's (accounts, classes).

## 8. Marketing plan

Order is by cost and by evidence. The first three need time, not money.

### 8.1 Search: one page per skill (the proven channel)

The model product grew mainly on articles for single Excel functions, each ending in a free exercise [17]. The same shape fits here:

- One page per task a beginner searches for: "how to duplicate a clip in Ableton Live", "Ableton piano roll shortcuts", "what is a backbeat", "sidechain compression explained".
- Each page has a short answer, then **the matching drill embedded and playable without sign-up**. A video tutorial cannot do that.
- 41 lessons with 162 drills give material for 80 or more pages. Write them in English first, then German and Spanish, where competition is thinner. **Assumption:** thinner competition in those languages is likely but not checked.
- **Technical need, still open:** the site uses hash routes, renders all text in the browser and has no sitemap (robots.txt and preview tags for shared links exist since 2026-11-17). Search pages need real URLs and server-rendered text. This is a build task before any content work.

### 8.2 Teachers: free year for a pilot and a link

- 20 pilot teachers, as in section 5. Sources: music teacher associations, the teachers' own social groups, music schools, and Ableton Certified Trainers (more than 390 in 53 countries [20]) who teach beginners.
- Each pilot gives a quote, a case story, and for schools a backlink, which feeds 8.1. The landing page has no quote and no learner number today; the pilots are the first source of both.
- UK and US are easier first markets than German state schools: in Germany the school authority, not the teacher, usually buys, and needs a data processing agreement first [21]. Private music schools and private tutors in Germany can buy at once.
- Curricula give a hook: UK BTEC and A-level Music Technology are built on DAW work [22].

### 8.3 Creators: affiliate links

- Tutorial channels reach the exact audience: You Suck at Producing about 370,000 subscribers, EDM Tips 308,000, Production Music Live 174,000, Seed to Stage 114,000 [23].
- Usual commission in this niche is 15% to 20% [24]. Offer **30% of the first payment**, plus free access for the creator's audience to a drill that matches a video. Cost only on a sale. At the cautious value of €41, 30% of a monthly first payment is about €5; check that this is worth a creator's time before offering it.
- Start with small channels (5,000 to 50,000 subscribers) and German or Spanish ones. They answer e-mail.

### 8.4 Communities

- r/ableton has about 220,000 members and a Discord with about 11,000; r/WeAreTheMusicMakers about 900,000 [25].
- These groups punish advertising. Post drills that answer a question someone asked, as a free link with no sign-up. One useful answer per week beats one launch post.
- A launch post belongs on Product Hunt, Hacker News ("Show HN: I built a browser simulator to learn a DAW") and r/SideProject, where builders are the audience.
- Most readers of these posts are on a phone, and the simulator needs a keyboard. Without a way to send the link to oneself, that traffic is lost.

### 8.5 Own channels

- Short screen recordings of one drill each, 20 to 40 seconds, for YouTube Shorts, Instagram and TikTok. The product is visual and makes sound; that is free content.
- E-mail: offer "save your progress" after module 02. With account-synced progress this becomes a real offer: sign in and the progress follows you. Course launches convert about 1% to 2% of a list by common report [26], so the list matters only when it is large.

### 8.6 Not at the start

- **Paid ads.** No cost-per-click data was found for this niche, and at €41 to €63 per customer the margin for error is small. Test with €200 only after the funnel numbers from section 7 exist.
- **Marketplaces** (Udemy and similar). They set the price and own the customer.

## 9. Status and next 90 days

**Done by 2026-11-17:**

| Area | Done |
|---|---|
| Brand | Certificate renamed. Own look for the simulator. Footer disclaimer. Domain clipdrill.app |
| Legal | Imprint, privacy policy, terms and withdrawal text, cancellation page, consent box at checkout: live, drafted without a lawyer |
| Product | 41 lessons, Studio, set check, Arrangement, automation, sidechain, 8 tracks, export, speed run, classroom mode with saved sets |
| Payments | Accounts for buyers, Stripe Checkout, webhook, server-side plan, customer portal: written and unit-tested against a sandbox. Not deployed, never run end to end |

**Left, in order.** Nobody can buy today, so the first block is what stands between the product and the first sale.

| When | Product and legal | Marketing |
|---|---|---|
| Before the first sale | Try Ableton Learn for one hour. Close the class loophole and protect the cancellation endpoint (in work, 2026-11-17). Stripe go-live: deploy the billing functions, live price ids, one real purchase, refund and cancellation. Deploy the current site. App Check on | Five real beginners do the free modules while the owner watches; time them |
| Weeks 1 to 3 | Account-synced progress (in work). Analytics and error reporting, after the owner picks the services; update the privacy policy. Lawyer: trademark hour and the points in docs/legal-review.md. Decide the lifetime price (section 6.1) | List 50 teachers and 30 small creators. First 5 pilot teachers, one real class each |
| Weeks 4 to 8 | Real URLs and server-rendered pages for search, sitemap. Hero that shows the simulator, "send me the link" on phones. Fix what the learners and pilots found | First 15 skill pages in English. Short videos from the same drills |
| Weeks 9 to 12 | Voice-over for the 12 new lessons. Native review of Spanish and German. Teacher plan, if the pilots ask for it. More content (section 6.1) | Public launch posts. Affiliate offer to creators. Pilot quotes on the site. Second language for skill pages |

## 10. Decisions and stop rules

**Decisions this plan makes** (change them here, then in the product):

1. **Changed 2026-12-17:** learners pay €29.95 once for every lesson; teachers pay €19.99 a month, which unlocks every lesson for their classes. Monthly and annual are no longer sold. Before: Currency EUR, prices €9.99 / €49.99 / €129, VAT included. Monthly stays. Lifetime was lowered from €199 on 2026-11-17 (section 6.1). Monthly and annual were lowered from €19.99 / €59.99 on 2026-11-24; the unit economics in sections 5 to 7 still use the old prices.
2. Seller of record is Link (Stripe Managed Payments). Refund is the legal right of withdrawal.
3. Classroom mode is a free beta: class members get the free modules, full access by owner's grant. Teacher plan (flat, €129 per year net, 60 students, first 20 teachers free for one year) is a proposal.
4. Individuals before schools; UK, US and private tutors before German state schools.
5. Search pages, teachers and creators before ads.
6. Simulator: copy Live's behaviour, keep the look our own. No letter to Ableton.
7. One promise: learn Live by doing. The set check and the capstone are the end of the course.

**Stop or change course if:**

- Ableton objects to the layout or the use of its name, and the changed product no longer teaches the real workflow.
- Ableton Learn covers drills, ear training and classrooms for free.
- After 6 months with search pages live: fewer than 3,000 visitors per month, or fewer than 0.2% of visitors buy.
- More than half of the buyers choose monthly and cancel in the first month, and more content does not change that.
- Fewer than 5 of the 20 pilot teachers use it a second time.

## 11. Open questions for the owner

Answered since draft 1: the domain (clipdrill.app), the letter to Ableton (no), the Monthly plan (kept), the seller of record (Link).

Still open:

1. **Ableton Learn:** will you use it for an hour this week? Every other decision depends on what it covers.
2. **Lifetime price:** answered 2026-11-17: lowered to €129. Review after the first 50 buyers.
3. **Analytics and error reporting:** which services, and do you accept changing "no analytics" in the privacy policy to "no tracking cookies, anonymous visit counts"?
4. **Teacher plan:** is the flat €129 plan right, or does the pricing page keep "per-seat pricing comes later"? Who gets the first full-access grants?
5. **Lawyer:** is there a budget of about €1,000 to €3,000, and does the trademark hour happen before the launch posts?
6. **Hours per week:** how many go into this? The base scenario needs steady content work, in lessons and in search pages; the product alone will not bring visitors.
7. **Kleinunternehmer:** who checks how the sales through Link count for the turnover limit?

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

**Not verified:** the fee of Stripe Managed Payments (Link as seller); the real time a learner needs for the course; what Ableton Learn covers; any official Ableton user count; official prices for Melodics, Soundtrap, Skillshare, Udemy; cost per click for "learn ableton"; entry numbers for UK Music Technology courses; how each German state lists school software; whether German and Spanish search competition is thinner.
