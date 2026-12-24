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

## 5. Problems to fix before a public launch

1. **Each phone install downloads the whole question bank.** One question is one database read, and the free
   Firebase plan allows 50,000 reads a day. With 5,000 questions, 10 installs use up the day and the
   service stops for everyone. Fix: download only the student's goal, packed many questions per document.
2. **Web Home reads too much.** It loads every past test, mistake and bookmark, and up to 100 leaderboard rows, on each visit.
   Fix: one small summary document per student, and a short leaderboard query.
3. **Leaderboard scores can be faked.** The browser writes its own score and the rules do not check it.
   Fix now: rules that limit how much a score can rise at once. Full fix later: score on the server (needs the paid Firebase plan).
4. **An unfinished test is lost** if the page is closed. Fix: save it on the device and offer to continue.
5. **No way to report a wrong question.** Fix: a report link on each question and an admin list.
6. **Images are heavy.** Two contributor photos are about 2 MB each and the logo is 0.8 MB. Fix: resize them.
7. **Android package name** is `com.example.topperhubv1`, which Google Play does not accept.
8. **Legal pages show a placeholder email.**

## 6. Phases

Each phase ends with something you can open and check.

### Website

| Phase | Work | Done when |
|---|---|---|
| W1 Foundation | New stylesheet, header, menu, shared parts; remove unused files | Every page opens in the new frame |
| W2 Goal and Home | Goal choice after sign-up, new Home, summary document | A new student reaches the first question in under a minute |
| W3 Learn and Practice | Chapter page, Practice page, question screen, resume, results, report a problem | All ways to start a test work, 5 to 250 questions |
| W4 Progress and account | Progress, leaderboard, account | Old menu is gone |
| W5 Admin | New menu, one table style, problem reports | Staff can add, import and fix without help |
| W6 Launch | Landing page, sign-in, image sizes, rules, checks on real phones | Site is live |

### Android

| Phase | Work | Done when |
|---|---|---|
| A1 Foundation | Same colours, font and four tabs; remove empty files; new package name | `flutter analyze` is clean |
| A2 Screens | Goal, Home, Learn, Practice, Question, Progress to match the web | Same account shows the same progress on both |
| A3 Offline packs | Download by goal, not the whole bank | An install costs tens of reads, not thousands |
| A4 Release | Signed build, store listing, closed test, then production | Live on Google Play |

Google Play note: a **personal** developer account created after 13 November 2023 must run a closed test with at least
12 testers for 14 days in a row before it can publish. Start that early.

## 7. Not in version 1

Paid plans, teacher classes, live contests, chat, AI answers, iPhone app. Each can be added later without changing the four sections.

## 8. Needed from the owner

1. Approval of the structure and the design.
2. The list of goals to offer at launch.
3. A support email address.
4. The Android package name (suggested: `com.topperhub.app`) and a new `google-services.json` for it.
5. Is the Google Play account personal or an organisation, and when was it created?
