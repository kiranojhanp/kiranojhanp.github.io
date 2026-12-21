---
title: "You Could Use Hinduism to Navigate Life"
date: 2026-12-21
draft: false
summary: "Hinduism's four aims offer a bigger picture than a flat to-do list. A small AI workflow sorts a daily brain dump into dharma, artha, kāma and mokṣa while leaving judgment to the person."
aliases:
  - /writing/four-dimensions-of-life/
  - /writing/ai-can-read-the-library/
---

Hinduism is usually introduced through its gods. There are many of them, with many names and forms, and the festivals and temples are hard to miss. That introduction is not wrong. It just makes Hinduism sound like a religion of beliefs.

It is a religion, but not only a religion of beliefs. It is a way of life, and its central questions are practical: what you owe, how you make a living, how you enjoy the life you have been given, and what all of this is for? The four puruṣārthas, dharma, artha, kāma and mokṣa, are the clearest statement of that orientation.[^1]

Dharma covers what is owed: duty, relationship, integrity and the order that makes a life liveable with other people. Artha is the material and practical side: work, money, skills and security. Kāma is enjoyment, intimacy, beauty and everything that makes a day worth experiencing. Mokṣa is release, self-knowledge and the limit of every other pursuit. The classical texts do not treat these as a simple checklist; they argue about their scope, rank and relation to one another.[^2] The list is not meant to be neat. It is meant to stop one part of life from pretending to be the whole.

The rest of the tradition keeps asking how those aims fit into an actual life. The Kāmasūtra maps different aims to different stages of life. The laws of Manu place liberation after debts to teachers, ancestors and the community. Yājñavalkya says no stage of life is itself the cause of dharma; practice is.[^3] Whatever one makes of the social world these texts assume, the same idea runs through them: a human life has duties, seasons and a direction. It is something to be understood and lived, not just believed.

But a way of life still needs a way to find its way. Knowing that a life has four dimensions does not tell you which one is out of proportion this season, or what to do when they conflict.

## Why a random to-do list is not enough

A list does not answer that question. Everything goes into one queue: reply to an email, finish the invoice, call home, buy groceries, read a chapter, worry about money. The list tells you what might be done next. It says nothing about what kind of good a task serves, which part of life it belongs to, or what season the list belongs to.

When every task sits in the same queue, the loudest or easiest one sets the standard. Paid work can easily become the whole of life. Family and obligations turn into guilt. Enjoyment waits until the work is finished, and the question of what all of it is for never gets a slot. The same person can owe something to a parent, need to earn a living, want to enjoy a walk and want to be free of wanting. The four aims do not pretend those goods can be priced in one currency.

Each task can then get one primary aim: what good is it serving now? The list is read against the season, not urgency alone. Giving each aim twenty-five percent would miss the point. What matters is the season: a main aim, obligations that cannot be dropped, side aims that need protection and a horizon beyond today's tasks. A job offer is not only an artha question; it also changes what a person owes at home, how much space remains for kāma and whether the work serves something beyond status. A family obligation is more than a dharma question too: it can be a source of kāma or a threat to the material base. Naming those dimensions does not reduce them to one score.

Mokṣa can make the framework sound like something only for renunciants. The other three aims belong to ordinary life, though, and mokṣa is the limit that keeps them from becoming the whole of it. All four are useful in ordinary decisions.

## A library, not a manual

The four aims are not a productivity formula invented for the modern day. They come out of a tradition with no single manual. Hinduism has no founder, no central authority and no universally binding creed. It is a family of traditions: Vedic and Upaniṣadic, epic and Purāṇic, Śaiva, Vaiṣṇava, Śākta and Smārta; dualist, qualified non-dualist and non-dualist schools. They share texts and practices, and they disagree about metaphysics, ritual, authority and even the status of the guru.[^4]

The result is a very large, old, multilingual, argumentative library, not a shortage of wisdom.

Nobody could read the whole thing before deciding how to live. Most people would not have the language, time or training to move between the Vedas, the Upanishads, the epics, the Purāṇas, the dharma texts, the commentaries and the living traditions that interpret them. A literate scholar might spend a lifetime on a fraction of it. And that is before asking which text speaks to this person, at this stage, with this temperament, in this situation.

A library that large does not answer a personal question by itself. Someone has to connect it to a particular life. The tradition's answer was the guru–śiṣya parampara, the teacher–student lineage: a teacher took on a student, chose teachings suited to that person, corrected mistakes, showed how to live and passed on a lineage of practice. The relationship was not meant to replace inquiry. The Bhagavad Gītā recommends approaching a teacher with humility, inquiry and service (4.34), and the tradition's own teachers warn against blind obedience.[^5]

The system was demanding. It required proximity, time, trust, submission and a teacher who was actually available. It worked when there was a family guru, a local community, a living lineage and a student willing to stay. It left out anyone without those conditions. In a mobile, urban, partly digital world, many people have no family guru to ask, no local teacher they trust and no clear way to know which of the many traditions and texts is speaking to them.

The bottleneck was never a lack of frameworks; it was the cost of getting guidance. The philosophy and the library were already there. What stood between them and a person's Tuesday morning was a teacher.

In the last few years, AI has appeared at that bottleneck too.

## What AI actually changes

The change is at the point of access. AI can find relevant passages across more texts than a person can hold in memory, explain a Sanskrit term, compare two commentaries, translate a difficult idea into ordinary language and ask what a teaching might mean for a decision at hand. It can also remember the goals and constraints a person has already stated and keep more than one aim in view: the need to earn money, the duty to family, the wish to enjoy the life one has, and the question of what all this is for.

For someone without a local teacher, that is the difference between a closed library and an open one. It is a first pass: a patient tutor that helps a student arrive at better questions.

The workflow here uses that access. It asks AI to hold a stated season, a few aims and a messy daily dump in view at the same time and return a short, ordered list. Choosing the season, naming the non-negotiables and deciding what to do when aims collide stay with the person.

## A real run of the skill

The workflow built for this is a small Agent Skill (a Markdown workflow an AI agent can load): [purushartha-life-assistant](https://github.com/kiranojhanp/skills/tree/main/skills/purushartha-life-assistant). A `GOALS.md` file is the season hypothesis written down: it names the current season and main aim, the non-negotiables, the side aims and the horizon. The skill sorts a raw daily dump into non-negotiables, main missions, side missions and a holding list called Later. Every task gets one primary aim and, when useful, a secondary one. It does not edit goals or invent moral answers; it returns a sorted list for the user to review.

Here is the output of a fresh agent run using the published skill. The goals file:

```markdown
season: build a base in the West
main: artha

non_negotiable:
  - family

side:
  - kama: rest and relationships
  - moksha: study and practice

horizon:
  - return to Nepal and live quietly in the Himalayas
```

The daily dump:

```text
Finish the invoice by Friday. Call home. Want to hike Saturday.
Keep meaning to read one chapter before bed, then scroll instead.
Worried about money again.
```

The output from the skill:

```markdown
# Today

## Non-negotiables
- [ ] Call home — dharma

## Main missions
- [ ] Finish the invoice by Friday — artha — fixed Friday deadline

## Side missions
- [ ] Hike Saturday — kama

## Later
- [ ] Read one chapter before bed — moksha

## Notes
- Worried about money again.
- Bedtime reading keeps turning into scrolling.
```

The assistant pulled out four actions and gave each one primary aim. The family call went under Non-negotiables, ahead of paid work, because the goals file made family non-negotiable; the invoice stayed the main mission because artha is the season's main aim. Kāma and mokṣa are both listed as side aims, but the hike was a concrete plan for Saturday, so it went under Side missions. The bedtime reading was a recurring intention already slipping into scrolling, so it went to Later, with the pattern noted. The worry about money stayed in Notes too, because it was not an action. The assistant did not decide on its own that family mattered more than paid work; it followed the goals file. The file already made family non-negotiable, and the user still has to decide what to do when both collide.

The raw dump held four actions and a worry. The output turns that into a small picture of the day: an obligation that outranks the queue, one main mission, one side mission, one task kept for Later and one worry that is not a task.

## For people of other faiths

Nothing in the workflow requires sharing the beliefs behind it. The labels are questions rather than membership tests, so people of other faiths, or of none, can use them. Hinduism is not a single system, so there is no clean line between its “way of life” and its “religion.” The four aims come embedded in a world of metaphysics, practice and community. A framework can still be used without accepting every claim inside it.

A Christian, Muslim, Jew, Buddhist, secular humanist or person of no faith can ask the four questions (what is owed, what is being built, what is being experienced, what is being sought) without adopting Hindu views of God, the self, karma or rebirth. The questions travel because they name dimensions of any human life. That does not make them a neutral self-help product. They are Hindu answers to persistent human questions, and people have argued over them within the tradition for centuries.

The portable part is a discipline of attention. Someone outside the tradition can borrow the four-aim audit (asking those four questions of a decision), the idea of one's own duty (svadharma), the practice of acting without clinging to results, or the discipline of self-inquiry, and see whether any of it makes life clearer. A teacher from a Hindu lineage can also be a useful guide to a person of another faith without becoming that person's religious authority. That relationship can be apprenticeship and inquiry without conversion.

Borrowing is not extracting. It should come with attribution, context and respect for the people who kept the practice alive. Some practices belong to a lineage and require initiation or community; reading about them does not entitle anyone to them. That said, a person does not have to become Hindu to learn from a Hindu framework, and a Hindu does not have to treat every framework as a rival. The point is to become more attentive to one's own life, not to collect traditions like souvenirs.

## A warning: AI is not a guru

The workflow gives AI a narrow role. It is worth saying plainly what that role is not: AI has no realization, lineage or spiritual authority. It cannot give initiation (dīkṣā), sit with a student, live a teaching or take responsibility for another person's life. It can be confident and wrong. It can repeat the biases of its training data, flatten disagreements and tell a persuasive story that has no life behind it.

A guru was never just someone who had read more books. In the classical picture, a guru took on a student, chose teachings suited to that person, corrected mistakes, showed how to live and passed on a lineage of practice. The disciple still had to do the work. Swami Sivananda put it plainly: a guru can guide, clear doubts and point out the path, “but it is the disciple himself who has to walk every step in the spiritual path.” The same source adds: “The Guru cannot do Sadhana for the student.”[^6]

The gap between a claim and a track record is what game theory calls the problem of credible commitment. A promise counts only if the person would actually carry it out when the moment comes. Anyone can claim to be a guide, but the claim becomes credible through conduct, lineage, community and a record of how the teacher behaves when the student is difficult, the teaching is inconvenient and nobody is watching. Reputation is not proof of realization. It is a record that other people can observe and update.[^7]

AI has no such record with a particular student. It can sound authoritative, and it can be right, but it does not bear a cost for being wrong. It has no future in which it must live with the consequences, and it cannot bind itself to a relationship. Its claims cost it nothing and do not constrain what it does next. It can help a person lay out the options, the likely responses and the costs, but it cannot make the costly commitment that makes a guru a guru.

This is why the skill is a filing clerk, not a guru. It extracts actions, assigns aims and sorts them against a season you wrote down. It does not choose the season for you, edit your goals, invent moral answers or resolve a collision between two aims. When the family call and the invoice demand the same hour, the list can show you the trade-off. The decision is still yours.

None of this makes the framework unusable. It only sets the boundary. AI can be a patient tutor and a study partner. It can help write a season down and revise it; it cannot tell you which season you are actually in. The texts, commentaries, communities and living teachers remain the reference points against which its answers are checked. Used well, it should make the seeker more capable of asking, testing, practicing and finding real teachers, not more dependent on a machine that speaks with false certainty.

## What remains human

The workflow does not remove judgment; it makes the material for judgment easier to see. A daily list is still not a life. The aim is not another productivity score or a perfect map. It is to keep the bigger picture in view long enough to act: what you owe, what you are building, what makes the day worth living and what all of this is for. The framework does not decide those things for you. It keeps them in front of you while you decide, and the path still has to be walked.

[^1]: Hinduism as a way of life is a broad description, not a claim that every Hindu tradition defines the good life in the same way. For the four aims and their history, see Patrick Olivelle, “From Trivarga to Puruṣārtha: A Chapter in Indian Moral Philosophy,” *Journal of the American Oriental Society* 139, no. 2 (2019): 381–396, https://doi.org/10.7817/jameroriesoci.139.2.0381. Olivelle argues that the older scheme is the *trivarga* (dharma, artha, kāma); *mokṣa* is added later and “rests uneasily” beside the other three because it requires cessation rather than coordinated pursuit. The fourfold list is therefore a later working framework, not a single timeless creed.

[^2]: Manusmṛti 2.12; Yājñavalkya Smṛti 1.7; Bhagavad Gītā 3.35; Arthaśāstra 1.7.3–7; Kāmasūtra 1.2.9, 1.2.11–12, 1.2.37–41; Bhagavad Gītā 7.11, 3.37; Kaṭha Upaniṣad 1.2.1–2, 1.2.23; Patañjali, Yoga Sūtra 4.34. Working translations. For published versions, see Patrick Olivelle's translations of *Manu's Code of Law* (2005), *Yājñavalkya: A Treatise on Dharma* (2019), *King, Governance, and Law in Ancient India* (2013), and *The Early Upaniṣads* (1998), plus Wendy Doniger and Sudhir Kakar's *Kamasutra* (2002).

[^3]: Kāmasūtra 1.2.1–5; Manusmṛti 6.35–37, 6.87–90; Yājñavalkya Smṛti 3.65. Manu's three debts are Veda study, offspring and sacrifice. On the Kāmasūtra's life-stage passage, including the possibility that its mention of mokṣa is a later interpolation, see Olivelle, “From Trivarga to Puruṣārtha,” 386–387. These are historically situated models, not a compulsory calendar for modern life.

[^4]: On the plurality of schools and the differing status of the guru, see C.V. Rajan, [“Understanding the role and purpose of Guru in Hinduism,”](https://hinduismwayoflife.com/2018/02/05/understanding-the-role-and-purpose-of-guru-in-hinduism/) *Hinduism Way of Life*, 5 February 2018; and ISKCON Educational Services, [“Scripture and Guru,”](https://iskconeducationalservices.org/HoH/concepts/key-concepts/scripture-and-guru/) *Heart of Hinduism*. Both are tradition-internal teaching resources, not neutral academic surveys. The ISKCON page notes that some traditions equate the guru with God while most bhakti schools see the guru as God's representative.

[^5]: Rajan, “Understanding the role and purpose of Guru in Hinduism”; ISKCON Educational Services, “Scripture and Guru.” The ISKCON page describes the guru as central to understanding scripture and transmission through *sampradaya*, and cites Bhagavad Gītā 4.2 and 4.34. Rajan describes different levels of guru, family gurus, multiple teachers at different stages, and the possibility of the inner guru when a physical teacher is unavailable. The Gītā's 4.34 recommends approaching a teacher with humility, inquiry and service; the “blind obedience” reading is explicitly rejected in the ISKCON page.

[^6]: C.V. Rajan, “Understanding the role and purpose of Guru in Hinduism,” quoting Swami Sivananda: “The Guru can guide the student, clear his doubts, pave the way, remove the snares, pitfalls and obstacles and throw light on the path. But it is the disciple himself who has to walk every step in the spiritual path.” The same passage says, “The Guru cannot do Sadhana for the student.”

[^7]: Giacomo Bonanno, *Game Theory: An Open Access Textbook*, 3rd ed. (2024), pp. 564–569, on reputation and credible signaling under incomplete information.
