# Content contract (decks and cards)

This is the shared contract between the content authors, the schema package and the web app.
The zod schema in `packages/schema` implements it; CI fails on any violation.

## Layout

```
decks/<deck-id>/deck.yaml               # deck metadata + course order
decks/<deck-id>/courses/<course-id>.yaml # one course: title, public URL, sections
decks/<deck-id>/cards/<course-id>.yaml   # the cards for that course (a YAML list)
```

## deck.yaml

```yaml
id: ops-agent # kebab-case, used in URLs: /flashcards/ops-agent
title: Ops Agent Flashcards
tagline: One sentence shown on the deck tile.
contentAsOf: 2026-12-11 # date the cards were last checked against the sources
icon: bot # a lucide-react icon name (kebab-case)
accent: "#f59e0b" # hex colour used for the deck theme
courses: [devops, networking, code-change-risk, well-architected] # display order
further: # deck-level reading: announcements, docs home, news feeds
  - { title: "...", url: "https://..." }
```

## courses/<course-id>.yaml

```yaml
id: devops
title: Getting Started with AWS Ops Agent for DevOps # exact public course title
url: https://skillbuilder.aws/learn/<id>/<slug>/<product> # public course page (never a renderer URL)
level: Fundamental # as listed on Skill Builder, if known
sections: # course sections in course order; titles as shown in the course
  - { id: introduction, title: "Course introduction" }
  - { id: investigations, title: "..." }
```

## cards/<course-id>.yaml

A YAML list. Every card:

| field        | required     | notes                                                                                                                                                                                                      |
| ------------ | ------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`         | yes          | kebab-case, globally unique in the deck, prefixed with the course id: `devops-investigation-trigger`. Never change an id once published (progress is keyed on it).                                         |
| `course`     | yes          | course id                                                                                                                                                                                                  |
| `section`    | yes          | a section `id` from the course file                                                                                                                                                                        |
| `concept`    | yes          | kebab-case concept slug; several cards may share a concept (mastery rolls up per concept)                                                                                                                  |
| `type`       | yes          | `flip` \| `single` \| `multi` \| `order`                                                                                                                                                                   |
| `difficulty` | yes          | 1 (recall) \| 2 (understand) \| 3 (apply to a scenario)                                                                                                                                                    |
| `prompt`     | yes          | the question, own words, ≤ 280 chars                                                                                                                                                                       |
| `answer`     | flip only    | the back of the card, ≤ 280 chars                                                                                                                                                                          |
| `choices`    | single/multi | 3–5 items `{ text, correct: bool, why? }`; `single` has exactly one correct; `multi` has ≥ 2 correct; **every incorrect choice has a `why`** (1–2 sentences: why it is wrong / what it actually describes) |
| `steps`      | order only   | 3–6 strings in the correct order (the app shuffles them)                                                                                                                                                   |
| `explain`    | yes          | 1–3 sentences in our own words: why the answer is right                                                                                                                                                    |
| `learnMore`  | no           | extra links `{ title, url }` (AWS docs, What's New post, blog). Only URLs verified to resolve. The course link is implicit (course + section).                                                             |

## Content rules (public repo, AWS Learner Terms)

- Everything in our own words. No sentence copied from the course; no run of 8+ consecutive words matching the source.
- Do not reuse the course's knowledge-check or assessment questions, not even reworded; test the same concepts from a different angle.
- No course diagrams, screenshots or transcripts.
- Balance choice lengths: the right answer must not be guessable by size. `pnpm validate` fails a `single`/`multi` card whose longest correct choice is more than 1.25x and more than 2 words longer than its longest wrong choice, and a card file where the correct choice is the single longest on more than half of its `single` cards. Aim for about a quarter (chance level); do not overcorrect to "never the longest". Pad wrong choices with real detail in the same register, not filler.
- The goal is to entice the player to take the full course: cards are short, and each points to the section where the full explanation lives.
- Facts only from the course or official AWS pages. Ops Agent is a new service (re:Invent 2026); do not invent features.
