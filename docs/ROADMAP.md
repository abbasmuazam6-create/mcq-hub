# Topper Hub roadmap

The order of work for the whole platform, and what is finished. Updated with every delivery.
Website: this repository. Android app: `mcqbankmobile` (on the computer: `mcq-hub/topperhubv1`).

**Built** = written and in the code. **Checked** = how it was tested.

## Delivery 1, 24 December 2026

| What | Website | Android | Checked |
| --- | --- | --- | --- |
| Returning students get syllabus changes | Built | Not affected | Website: browser test |
| Diagrams are saved, and kept when a question is edited | Built | – | Browser test |
| Hidden chapters hide their topics and questions | Built | Built | Website: browser test. Android: test written |
| A chapter with notes or videos cannot be deleted by mistake | Built | – | Browser test |
| Deleted chapters disappear from phones | – | Built | Not run |
| Results from phone and website add up, nothing overwritten | Built | Built | Website: browser test |
| Tests finished without internet are kept and uploaded later | – | Built | Test written |
| Signing out no longer deletes work; private data per student | – | Built | Test written |
| Bookmarks match in both apps | Built | Built | Website: browser test |
| Draft videos hidden from students | Was correct | Built | Not run |
| Daily tasks, daily goal, streak | Built | Built | Website: tests. Android: test written |
| Messages and admin announcements | Built | Built | Website: browser test |
| Study, revision and streak reminders | – | Built | Test written for the plan, not for the phone part |
| Sound, vibration, celebrations, with switches | Built | Built | Website: browser test |
| Scientific calculator | Built | Built | Website: tests. Android: same tests written |
| Leaderboard rules: own entry only, limited points per test | Built | Same rules | Not run |

Android code has not been compiled yet. Run `flutter analyze` and `flutter test` before using it.

## Delivery 2, 24 and 25 December 2026

| What | Website | Android | Checked |
| --- | --- | --- | --- |
| 3D engine with joystick, touch, mouse and keyboard | Built | Built, works offline | Browser test |
| Lab: inside the animal cell | Built | Built | Browser test, whole tour |
| Lab: simple pendulum | Built | Built | Browser test, physics tests |

The app screens are not compiled yet, and the labs are not yet tried on a real phone.

## Next

1. Firebase notifications in the Android app
2. More labs, in the order of `docs/LABS.md`. This is the main priority
3. Published packs: fast sync, no full question download, drafts closed to students
4. Shared chapter library (common chapters plus board-specific content)
5. Formulas, chemistry, diagrams and notes that look the same in both apps; PDF reader
6. Structured lessons with learning objectives. Labs become blocks inside lessons
7. Maths tools: 2D graphing, equation solver, formula library
8. English Academy: levels, vocabulary, listening, speaking
9. Digital Library, Skills Academy, Careers
10. Certificates, portfolio, deeper analytics
11. AI Study Companion, and Student Community

## Decisions only the owner can make

| Decision | Why it matters | Needed before |
| --- | --- | --- |
| Paid Firebase plan (Blaze) | AI tutor, file uploads, and sending notifications automatically from our own Admin. Sending by hand from the Firebase Console is free | Step 11, and file uploads in 5 |
| Who moderates the community | Students under 18 will use it | Step 11 |
| Subtopics, topic completion, Urdu, teacher publishing, offline limits | See the Module 1 blueprint, section 17 | Steps 3 to 6 |

## Rules for changes

- Never test on live student data.
- Record ids never change. New fields are optional.
- Rules that exist in both apps are changed together: `js/core/daily.js` with `daily_plan.dart`, `js/core/calc.js` with `calc_engine.dart`.
- Deploy only from `mcq-hub`, never from `topperhubv1`.
- Website tests: `npm test`. Android tests: `flutter test`.
