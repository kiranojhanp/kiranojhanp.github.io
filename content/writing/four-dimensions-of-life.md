---
title: "Build an AI Life Assistant Around the Four Puruṣārthas"
date: 2026-12-21
draft: false
summary: "A practical guide: one goals file, one daily brain dump, and an AI assistant that sorts tasks into dharma, artha, kama and moksha. Includes the prompt, priority rules and what not to automate."
---

Most life systems start with one goal: get the next role, earn more, keep going. That works while the ladder is stable. When AI changes the work, or a move changes the country, the next rung stops being obvious. The question underneath is harder: what are you aiming at?

Long lists don't solve that, especially if you're neurodivergent and a plan that only lives in your head isn't a plan. This guide describes a small alternative: one goals file, one daily brain dump, and an AI assistant that turns the dump into a short Markdown list sorted by four labels. The labels are the puruṣārthas: dharma, artha, kāma and mokṣa.

The setup is less a philosophy of life than a todo system that forces you to remember that money, family, pleasure and whatever this is all for are different kinds of things. The goal is simple: turn a messy dump into a few actions that fit the current season. If it works, it works.

## What you need

Three files and an assistant:

- `GOALS.md` — what you're aiming at, and which aim is the main mission this season.
- A daily dump — whatever is in your head, written down without editing. A note, a scratch file, a message to yourself. Anywhere works.
- A place for the output — another Markdown file is plenty.
- An AI assistant that can read the goals file and return Markdown. File access is convenient; copy-pasting works too.

That's it. No app, no database, no plugin. The automation is just capture, extraction, sorting and a short review.

## Step 1: Write `GOALS.md`

The assistant can't prioritize what you haven't named. `GOALS.md` is the one file that tells it what matters and what season you're in. It shouldn't contain every wish you've ever had. It should contain the few things you're actually building toward, plus one honest answer to: what is the bottleneck right now?

A sample file:

```markdown
# GOALS.md

season: build a base in the West
main: artha

non_negotiable:
  - family

side:
  - kama: relationships, rest, time in Nepal
  - moksha: study and practice

horizon:
  - financial freedom
  - children, someday
  - return to Nepal and live quietly in the Himalayas
```

The fields are doing different jobs:

- **`season`** says what life is asking for now. It is not a permanent identity.
- **`main`** is the one aim that gets first attention. In this sample, artha is main because the season is building a financial base in the West. If everything is main, nothing is.
- **`non_negotiable`** is for obligations that override the queue. Family is not a side mission.
- **`side`** is for the other aims that need protection, not equal hours.
- **`horizon`** is the direction, not this week's task list.

Priorities change with the stage, not with the mood of the day. The Kāmasūtra lays out a life in stages — learning and the beginnings of artha in childhood, kāma in youth, dharma and mokṣa in old age — then immediately adds that life is uncertain, so you pursue what the moment allows (1.2.1–5). Manu puts mokṣa after the three debts are paid (6.35–37), and treats the householder as the support of the other stages (6.87–90). Yājñavalkya says no stage of life is itself the cause of dharma; practice is what matters (3.65). The practical point: a season sets the main mission, and a season is not a verdict.[^1]

The texts also disagree about ranking. The Kāmasūtra puts dharma above artha and kāma when they conflict (1.2.14–15). Kauṭilya makes artha paramount because dharma and kāma are rooted in it (Arthaśāstra 1.7.6–7). Manu records several views and settles on holding the three together (2.224). A goals file doesn't need to resolve that argument. It needs to name the current constraint.[^2]

## Step 2: Define the four labels

The fourfold scheme is later than the older trivarga of dharma, artha and kāma. This guide uses it as a working taxonomy, not a claim about what every Hindu text teaches.[^3] These are the working definitions:

| Label | Question | What gets filed there |
|---|---|---|
| Dharma | What do you owe? | family, duties, promises, integrity, the cost of how you earn |
| Artha | What do you build? | money, savings, skills, work, security |
| Kāma | What do you experience? | relationships, food, art, rest, beauty, a life worth living |
| Mokṣa | What do you seek? | self-knowledge, detachment, study, practice, the thing all the other goals are not |

Dharma covers more than personal ethics. In Manu, its roots include the Veda, smṛti, the conduct of good people and what satisfies one's own self (2.12). Yājñavalkya adds desire born of right resolve (1.7). Gautama starts with the Veda and the conduct of those who know it (Gautama 1.1.1–2). The Gītā makes it personal: better one's own dharma, even imperfectly done, than another's well performed (3.35; 18.47). For a task, the useful question is simpler: who or what has a claim on you here?[^4]

Artha is not just salary. The Arthaśāstra treats it as the means of gaining and protecting a whole social world, and Kauṭilya says it is paramount because dharma and kāma are rooted in it. The Kāmasūtra's definition is broader than a paycheck too: learning, land, gold, cattle, grain, household equipment and friends (1.2.9). For a task, ask what capability or security it builds. Not every task that makes money builds artha.[^5]

Kāma is not just sex. The Kāmasūtra defines it as the inclination of the senses toward their objects, the pleasure that comes with contact, and the more specific pleasures of intimacy (1.2.11–12). It treats kāma as a legitimate good, like food: necessary to the body, full of possible misuse, and not something to abandon because it can go wrong (1.2.37–38). The Gītā is stricter about attachment. Krishna says he is the desire in beings that is not contrary to dharma (7.11), and elsewhere the Gītā calls craving the enemy (3.37). In the system, kāma covers the part of life that is worth experiencing, not just the part that is worth accomplishing.[^6]

Mokṣa is the one that doesn't fit a todo list. The Kaṭha Upaniṣad distinguishes the good (śreyas) from the pleasant (preyas), and says the Self is not attained by discourse, intellect or much study; it is attained by the person whom the Self chooses (1.2.1–2, 1.2.23). When the desires in the heart are released, the mortal becomes immortal (2.3.14–15). Patañjali describes kaivalya as the guṇas settling, empty of human aims (Yoga Sūtra 4.34). A task tagged mokṣa is therefore a practice or a question, not a claim that doing it produces liberation.[^7]

And a single task can serve more than one aim. The Kāmasūtra says an act that serves two or three aims can be done; what's a problem is an act that serves one at the expense of the other two (1.2.39–41). That's why each task gets one primary tag and, if useful, a secondary one in parentheses. The primary tag is the intention you're acting from, not a metaphysical classification.[^8]

## Step 3: Set the priority rules

The assistant needs rules that aren't just "sort by importance." Importance is the thing you're trying to figure out. These rules work:

1. **Season beats aspiration.** `main` in `GOALS.md` sets what gets attention first. If artha is main while you're building a base, the assistant doesn't quietly promote a random project because it sounds exciting.
2. **Non-negotiables beat the queue.** Family and other explicit obligations override the current mission when they're at risk. The assistant can flag the conflict; it doesn't get to resolve it.
3. **Side missions are protected, not discarded.** Kāma and mokṣa get time and attention, but not equal hours. "Side" means not the current constraint.
4. **A conflict needs a judgment, not a formula.** The texts don't provide one ranking for every situation. When two aims collide, the assistant should show the trade-off instead of pretending the tags decide it.
5. **The hierarchy can change.** When the season changes, edit `GOALS.md` and rerun. Nothing about the current ordering is sacred.

That's the whole priority model. It's deliberately small. More rules would just move the judgment into the prompt.

## Step 4: Write the assistant prompt

This is the core of the setup. Put it in the assistant's project instructions, or paste it before the daily dump. It tells the model what to do and, more importantly, what not to do.

```text
You are a life-planning assistant. Your job is to turn a messy daily brain dump into a short, ordered Markdown task list. You do not set the user's goals.

Read GOALS.md, then read the daily dump.

Rules:
- Extract concrete actions only. Leave worries, ideas, and moods as notes unless there is an action in them.
- Give each task one primary aim: dharma, artha, kama, or moksha.
- If a task serves more than one aim, pick the primary intention and put the others in parentheses.
- Sort against GOALS.md:
  - Non-negotiables: obligations that override the queue.
  - Main missions: what the current season is built around.
  - Side missions: important, but not the current bottleneck.
  - Later: anything that should not compete for attention today.
- Cut the list to the smallest set that still moves the main mission. Move the rest to Later.
- Ask at most two questions, and only when the answer changes the aim or the priority.
- Never edit GOALS.md. Never invent a goal. Never turn a tag into a moral judgment.

Return Markdown only, in this shape:

# Today

## Non-negotiables
- [ ] ...

## Main missions
- [ ] Task — aim — one-line reason

## Side missions
- [ ] ...

## Later
- [ ] ...

## Questions
- ...
```

The output is a draft to argue with. If the tags are wrong, correct them. If a task is really three tasks, split it. If the list is still long, cut more.

## Step 5: Run the daily loop

The loop is short:

1. **Dump.** Write whatever is in your head. No headings, no tags, no attempts to be sensible.
2. **Run.** Give the assistant `GOALS.md` and the dump. Let it extract, tag, sort and cut.
3. **Review.** Read the output. Fix a tag if the primary intention is wrong. Delete anything that isn't actually today.
4. **Do the first thing.** The output isn't a plan for the rest of your life. It's the next action.

Here's a toy example. The dump:

```text
Finish the invoice. Call home. Want to hike Saturday.
Keep meaning to read one chapter before bed, then scroll instead.
```

The output:

```markdown
# Today

## Non-negotiables
- [ ] Call home — dharma

## Main missions
- [ ] Finish invoice — artha

## Side missions
- [ ] Book Saturday hike — kama
- [ ] Read one chapter, no phone — moksha (practice, not a result)
```

Nothing in that example is magic. The AI did four simple things: pulled out four actions, named the intention behind each, sorted them against the goals file, and made the next one obvious.

## A list is not a schedule

The output above is a holding tank with a shortlist on top. It is not proof that the day fits. A task system has three separate jobs: capture, schedule and remind. The AI can handle capture and triage. Scheduling and reminders belong on a calendar or whatever tool already does that. Sarah Kesty makes this distinction well in her [piece on to-do lists](https://www.psychologytoday.com/au/blog/brain-tools-school/202609/your-to-do-list-might-be-the-problem): the big list is the holding tank; the actual to-dos are scheduled.

Put the Today items on the calendar, with realistic blocks and reminders. Account for the time it takes to switch tasks. If the list does not fit the hours actually available, cut more. Do not ask the AI to guess durations. It can organize a task; it cannot know how long the invoice or the call will take unless told.

The same gap shows up in prioritization. A hard deadline or someone waiting on a reply can make a task urgent. Impact on money, relationships, health or values is a different question. Letting an easy item jump the queue is its own trap: clearing bookmarks or reorganizing a folder can feel productive while the main task waits. Easy wins are fine. A day of them is usually avoidance.

## What not to automate

The system is useful in the same way a good filing clerk is useful. It is not a substitute for judgment.

- **Don't let it set goals.** It can turn a dump into actions. It can't know what you owe, what you love, or what your life is for. Those stay with you.
- **Don't let it resolve moral conflicts.** It can show you that dharma and artha are pulling in different directions. It can't decide which one you can live with.
- **Don't let it see only what you're willing to admit.** The assistant only knows what you feed it. If you leave out what you're avoiding, it will organize your avoidance very neatly. Every task becoming artha is a sign the career ladder rebuilt itself with better vocabulary.
- **Don't turn mokṣa into a metric.** Reading more books, meditating more minutes, tracking more streaks — that's still achievement wearing different clothes. A task can be tagged mokṣa without making liberation another item on the list.
- **Don't call the assistant a guru too quickly.** A guru isn't a search engine with better manners. A guru is a person who has lived the thing, who is accountable for the relationship, and who is still there tomorrow. An AI can be a tutor, a mirror, a scribe and a questioner. It cannot be liberated, and it cannot make you liberated. Maybe it's a notebook that talks back. That's enough for triage, not enough for a spiritual teacher.

And the boring practical note: the daily dump is personal. Keep it somewhere you're comfortable with, use a tool you trust, and don't paste secrets into it. The goal is less friction, not a second job managing your second brain.

## What it comes down to

The system does not answer what your life is for. It keeps the current season and the next action in the same frame. A goals file can say: build a base in the West, earn money, support family, prepare for children, keep the way home in view. The assistant's job is to keep that in front of you while you do the work.

Most days the output should be a few tasks. On a good day it makes the next action obvious. On a bad day it shows that every entry is about money and none about the people the money is for.

The point isn't to optimize a life. It is to keep the reasons for the work in view while doing it. If the horizon is home — a place to return to, enough money to stay, enough peace to settle — the system exists to keep that visible. The rest is logistics.

The skill is on GitHub: [kiranojhanp/skills/skills/purushartha-life-assistant](https://github.com/kiranojhanp/skills/tree/main/skills/purushartha-life-assistant). It includes the `GOALS.md` template, the prompt, source notes and evaluation cases. Copy it into your assistant's skills folder if you want to run the same loop on your own dump.

If it works, it works.

[^1]: Kāmasūtra 1.2.1–5; Manusmṛti 6.35–37 and 6.87–90; Yājñavalkya Smṛti 3.65. Manu's three debts are Veda study, offspring and sacrifice. On the Kāmasūtra's life-stage passage, including the possibility that its mention of mokṣa is a later interpolation, see Olivelle, "From Trivarga to Puruṣārtha," 386–387.
[^2]: Kāmasūtra 1.2.14–15; Arthaśāstra 1.7.6–7; Manusmṛti 2.224. Translations and discussion in Olivelle, "From Trivarga to Puruṣārtha," 384–385 and 394.
[^3]: Patrick Olivelle, "From Trivarga to Puruṣārtha: A Chapter in Indian Moral Philosophy," *Journal of the American Oriental Society* 139, no. 2 (2019): 381–396, esp. 381–387 and 393–394, https://doi.org/10.7817/jameroriesoci.139.2.0381. Olivelle argues that trivarga is older, that puruṣārtha as a four-item scheme is a later development, and that mokṣa "rests uneasily" beside the other three because it requires cessation rather than coordinated pursuit. For the debate over whether the four aims are a distinctive Hindu axiology, see John M. Koller, "Puruṣārthas as Human Aims," *Philosophy East and West* 18, no. 4 (1968): 315–319; Arvind Sharma, "The Puruṣārthas: An Axiological Exploration of Hinduism," *Journal of Religious Ethics* 27, no. 2 (1999): 223–256; Donald R. Davis, Jr., "Being Hindu or Being Human: A Reappraisal of the Puruṣārthas," *International Journal of Hindu Studies* 8, nos. 1–3 (2004): 1–27.
[^4]: Manusmṛti 2.12; Yājñavalkya Smṛti 1.7; Gautama Dharmasūtra 1.1.1–2; Bhagavad Gītā 3.35 and 18.47. Working translations. For published translations, see Patrick Olivelle, *Manu's Code of Law* (Oxford University Press, 2005), *Yājñavalkya: A Treatise on Dharma* (Harvard University Press, 2019), and *Dharmasūtras* (Oxford University Press, 2000).
[^5]: Arthaśāstra 1.7.3–7; Kāmasūtra 1.2.9. For the Arthaśāstra passage, see Patrick Olivelle, *King, Governance, and Law in Ancient India: Kauṭilya's Arthaśāstra* (Oxford University Press, 2013), and his discussion in "From Trivarga to Puruṣārtha," 384–385. For the Kāmasūtra, see Wendy Doniger and Sudhir Kakar, trans., *Kamasutra* (Oxford University Press, 2002). Kauṭilya's claim that artha is paramount sits beside his warning that excessive pursuit of any one aim harms all three (1.7.3–5); it is not a license for greed.
[^6]: Kāmasūtra 1.2.11–12, 1.2.37–41 and 7.2.57–59; Bhagavad Gītā 7.11 and 3.37. The Kāmasūtra also insists on the woman's pleasure (2.1.30) and mutual accommodation (2.5.43), while containing passages that assume male control and coercion; this guide uses its account of kāma as a legitimate but bounded good, not as an endorsement of its social assumptions. Translations: Doniger and Kakar, *Kamasutra*; Gita Press Sanskrit text for the Gītā, with working renderings.
[^7]: Kaṭha Upaniṣad 1.2.1–2, 1.2.23 and 2.3.14–15; Patañjali, *Yoga Sūtra* 1.2 and 4.34. For the Kaṭha, see Patrick Olivelle, *The Early Upaniṣads* (Oxford University Press, 1998). The Yoga Sūtra rendering follows the standard text and B.K.S. Iyengar's Hindi commentary. Iyengar's suggestion of a "fifth puruṣārtha" of surrender is a modern devotional reading, not part of Patañjali's sūtra.
[^8]: Kāmasūtra 1.2.39–41. The passage allows an act serving one, two or all three aims, but rejects an act that serves one at the expense of the other two.
