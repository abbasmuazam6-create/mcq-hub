# Topper Hub: platform plan

Status: **proposed, waiting for approval** (24 December 2026).
Order of work: website first, then the Android app. Both follow this one plan.

## 1. Why it feels random today

The app never asks a student what they are preparing for. So it shows everything to everyone: every
board, nine equal menu items, nine equal tiles, and a separate menu on the phone.

| What | Today | Effect |
|---|---|---|
| Goal | Not asked. The last exam is only remembered in one browser. | An engineering student sees biology |
| Web menu | 10 items: Dashboard, Exam Prep, Custom Test, Games, Leaderboard, Weak Topics, History, Bookmarks, Mistakes, Account | No clear first step |
| Phone menu | 4 different tabs: Home, Study, Planner, Profile | Feels like another product |
| Look | 6 style files correcting each other, plus Tailwind compiled in the visitor's browser | Uneven and slow |
| Unused files | 20 empty files on web, 104 empty files on mobile | Harder to maintain |

## 2. The idea

**Pick a goal once. After that, always show the next useful thing to do.**

A goal is something like MDCAT, ECAT, or Class 11 Punjab Board. It decides which subjects, tests,
progress and leaderboard the student sees. It is saved in the account, so web and phone agree.

## 3. One structure for web and Android

| Section | Answers the question | Contains |
|---|---|---|
| **Home** | What do I do now? | Continue, today's goal, subjects, what to fix next, last test |
| **Learn** | Teach me this chapter | Subject, chapter, then notes, videos and topics in one place |
| **Practice** | Test me | Practice test for the goal, build your own test, mistakes, weak topics, saved questions, games |
| **Progress** | Am I improving? | Accuracy by subject, past tests, leaderboard |

The account button (top right) holds profile, goal, theme, password and delete account.
Every existing feature keeps a place. Nothing a student uses today is removed.

Android-only extras (offline use, study planner, focus timer, word of the day) stay, inside these four sections:
planner and word of the day in Home, offline downloads in the account page.

### Admin

| Group | Pages |
|---|---|
| Content | Questions, Syllabus, Notes, Videos, Exams |
| Students | Accounts, Problem reports (new) |
| System | Overview, Import history, Settings |

## 4. Design rules

- Taken from the logo: an answer sheet with filled circles. Circles show options, daily goal and topic mastery.
- Colours: navy `#0F2F66`, blue `#0B4FB3`, background `#F4F7FB`, text `#0F1F3D`, green `#14663A` only for correct, red `#A3261B` only for wrong.
- One font (Public Sans), one button style per importance, one card style. No gradients, glows, emoji icons or decorative motion.
- Light and dark theme from the same named colours. Buttons at least 44px on phones. Works with the keyboard.
- One new stylesheet replaces all old ones **and Tailwind**. No build step is needed on any computer.

## 5. Workflows

### Student, first day
Sign up, verify email, choose goal, answer 10 starter questions, land on Home with a first plan.
The starter questions tell us weak subjects, so Home is useful from the first minute.

### Student, every day
1. **Home** shows one main button (continue, or start today's 20 questions).
2. **Learn**: read the notes or watch the video of that topic.
3. **Practice**: answer questions, see the explanation at once.
4. Wrong answers go to **Mistakes** and come back after 1, 3, 7 and 21 days until answered correctly each time.
5. **Progress** updates, and Home picks the next topic.

### Two ways to answer questions

| | Practice | Exam test |
|---|---|---|
| Answer shown | After each question | Only at the end |
| Timer | Optional | Real exam time |
| Tools | Calculator, formulas, periodic table, rough work | Only what the real exam allows |
| Pattern | Any topic, 5 to 250 questions | Same subject split and number of questions as the real exam |

### Staff
Import or add, **Draft**, check, **Publish**, then student reports come back to a list, then fix and publish again.
Students never see drafts. Publishing also builds the fast question packs (section 8).

### Problem report
Student taps "Report a problem", picks a reason, staff see it in Admin, staff fix or dismiss it.

## 6. Student tools

A **Tools** button sits in the header on web and in the account menu on Android. In Practice, the same tools open
beside the question. They all run on the device: no database cost, and they work offline.

| Tool | What it does | Version |
|---|---|---|
| Scientific calculator | sin, cos, tan and inverses, log, ln, powers, roots, factorial, brackets, degrees or radians, memory, history | 1 |
| Formula sheets | By subject and chapter, searchable. Written by staff in Admin | 1 |
| Periodic table | Tap an element for mass, number, configuration | 1 |
| Unit converter and constants | Length, mass, energy, pressure, temperature, physical constants | 1 |
| Merit calculator | Aggregate from Matric, FSc and test marks | 1 |
| Study planner | Exam date, days left, chapters spread over the days | 1 |
| Focus timer | Study and break timer (already on Android) | 1 |
| Rough work | Drawing pad beside the question | 1 |
| Search | Find any chapter or topic | 1 |
| Word of the day | English with Urdu meaning (already on Android) | 1 |
| Past papers | Questions marked by exam and year | 1, if you have the papers |
| Flashcards | From formulas, definitions and mistakes | 2 |
| Predicted score | Needs enough real results to be honest | 2 |
| Share result as picture | | 2 |
| AI tutor | Costs money for every question asked | Later |

**Calculator rule.** Calculators are not allowed in the MDCAT hall (UHS instructions) or, by published guides, in ECAT.
So the calculator is open in Practice and hidden in those exam tests. Each exam gets a "calculator allowed" switch in Admin.

**Merit formulas are set in Admin, not in code.** They change every year and published guides disagree
(for ECAT, one says the test counts 30%, another 33%). Staff must enter them from the official notice.

## 7. Security

| # | Problem | Fix | Level |
|---|---|---|---|
| 1 | A suspended student could delete their profile and return as active. Introduced with "delete my account" on 24 December | Rule corrected in the repository. **Must be deployed** | High |
| 2 | Any student can overwrite another student's leaderboard entry, because the rule accepts an entry that only claims to be theirs | Allow only the student's own entry | High |
| 3 | A student can write any score | Limit how much a score may rise per test, and how often. Full fix needs server code (paid plan) | High |
| 4 | Any teacher account can delete the whole question bank | Teachers edit and draft; only admins delete or publish | High |
| 5 | No backup | Admin button that downloads everything as a file, weekly. Automatic backup needs the paid plan | High |
| 6 | The Excel library (SheetJS 0.18.5) has known weaknesses, fixed in 0.20.2. It also loads on every admin page | Host the fixed version ourselves, load it only on Import | Medium |
| 7 | Student records have no size or type checks | Rules check every field | Medium |
| 8 | Emails are not verified, so fake accounts are easy | Verify email before joining the leaderboard | Medium |
| 9 | Scripts can call the database directly | Firebase App Check, first in watch-only mode, then enforced | Medium |
| 10 | Links to notes accept any address type | Accept only https links | Medium |
| 11 | No content security policy | Add one once outside scripts are removed | Medium |

No app can fully stop a signed-in person copying questions that are shown on their screen. These steps stop bulk copying, not photos.

Owner's part: turn on two-step verification for the Google account that owns Firebase, and for every admin.

## 8. Speed

### What is slow, measured in the code
1. **Saved data is switched off by accident.** The code meant to keep data in the browser never runs, because the line before it
   always succeeds. So every visit downloads everything again.
2. Styles are compiled in the student's browser by the Tailwind script.
3. Home waits for all past tests, all mistakes, all bookmarks and up to 100 leaderboard rows before showing anything.
4. A 20-question test reads at least 60 questions, a 250-question test 500 or more.
5. **Each phone install downloads the whole question bank**, one read per question. The free Firebase plan allows 50,000 reads
   a day, so 5,000 questions and 10 installs use up the whole day.
6. Two photos of about 2 MB each and a 0.8 MB logo.

### Fixes
- **Question packs.** On Publish, questions are grouped about 100 to a document. A whole bank of 5,000 questions becomes about 50 reads instead of 5,000.
- One summary document per student for Home.
- Turn on saved data, so a second visit opens from the device. Clear it on sign out, for shared computers.
- Own stylesheet, only the icons we use, resized images.

### Targets, checked before every release

| | Target |
|---|---|
| First visit on an ordinary phone with 4G | Under 2.5 seconds |
| Later visits | Under 1 second |
| Moving to the next question | Instant, no waiting for the network |
| Database reads to open Home | 5 or fewer |
| Database reads for a normal day per student | About 15, which gives room for roughly 3,000 students a day on the free plan (estimate) |

## 9. Other problems to fix

1. An unfinished test is lost if the page is closed. Save it on the device and offer to continue.
2. The test history page needs a database index that is not in the repository.
3. The Android package name `com.example.topperhubv1` is not accepted by Google Play.
4. The legal pages show a placeholder email.

## 10. Phases

Each phase ends with something you can open and check. Safety and speed come first, because every later screen is built on them.

### Website

| Phase | Work | Done when |
|---|---|---|
| W1 Safety and speed base | Rules, backup button, saved data, question packs, summary document | Rules pass tests; Home opens with 5 reads |
| W2 Frame | New stylesheet, header, menu, shared parts; remove unused files | Every page opens in the new frame |
| W3 Goal and Home | Goal choice, starter questions, new Home | A new student reaches the first question in under a minute |
| W4 Learn and Practice | Chapter page, practice and exam modes, resume, mistakes schedule, report a problem | All ways to start a test work, 5 to 250 questions |
| W5 Tools | The version 1 tools in section 6 | Calculator passes a set of known answers |
| W6 Progress and account | Progress, leaderboard, account | Old menu is gone |
| W7 Admin | New menu, draft and publish, formulas, merit settings, reports | Staff can add, check and publish without help |
| W8 Launch | Landing page, sign-in, checks on real phones | Site is live |

### Android

| Phase | Work | Done when |
|---|---|---|
| A1 Foundation | Same colours, font and four tabs; remove empty files; new package name | `flutter analyze` is clean |
| A2 Screens | Goal, Home, Learn, Practice, Progress to match the web | Same account shows the same progress on both |
| A3 Packs and tools | Download question packs for the goal only; the same tools | An install costs tens of reads, not thousands |
| A4 Release | Daily reminder, signed build, store listing, closed test, production | Live on Google Play |

Google Play note: a **personal** developer account created after 13 November 2023 must run a closed test with at least
12 testers for 14 days in a row before it can publish. Start that early.

## 11. Not in version 1

Paid plans, teacher classes, live contests, chat, AI tutor, iPhone app. Each can be added later without changing the four sections.

## 12. Needed from the owner

1. Approval of the structure and the design.
2. The list of goals to offer at launch.
3. A support email address.
4. The Android package name (suggested: `com.topperhub.app`) and a new `google-services.json` for it.
5. Do you have past papers with years, and official merit formulas?
6. Is the Google Play account personal or an organisation, and when was it created?
