# NinerDay

An unofficial UNC Charlotte student companion for campus events, dining, transit, and class planning.

[Open NinerDay](https://ninerday.vercel.app/) · [API docs](https://n-a-testing--charlotte-events-d4-api.us-east.modal.run/docs) · [D5 submission](https://github.com/n-a-testing/ninerday/tree/d5-ninerday-final.1)

| Tab | What you can do |
| --- | --- |
| **Today** | See occupancy, all parking decks, your agenda, and favorite dining or study spots. Tap **Find an event with AI** to open personalized discovery. |
| **Events** | Swipe recommendations in **For You**, compare them in **Ranked List**, or browse **By Date**. Search and filter for Free Food. Saved events export to calendars. |
| **Dining** | See live counts and open official hours for SoVi and Social 704. Check menus when the provider responds. |
| **Map** | Find a residence hall, parking deck, or bus stop. Open public 25Live calendars or pin a dining or study spot. |
| **Schedule** | Add recurring classes and open building directions. |

Today can move between weeks or jump directly to a date. The campus map starts with UNC Charlotte Facilities aerial imagery. Use the map-style control to switch to OpenStreetMap streets. Atkins’ chart is an estimate for quick comparison, and the count comes from the live library feed.

## How event recommendations work

The Events tab pulls current listings from UNC Charlotte Campus Events and Niner Engage. **For you** uses a fitted logistic regression model that considers interests, free-text preferences, and saved events. **By Date** shows listings chronologically. **Search** looks for keywords across both calendars and puts title and location matches ahead of description-only matches. It handles common alternate terms and a limited typo in a title or location. Your date, calendar, and Free Food filters still apply. The ranked view can use the Supabase Edge scorer when Modal is slow or unavailable. The Vercel request gives Modal 2.2 seconds after calendar data arrives. Scoring orders listings by likely relevance.

The **Free food** badge comes from a set of text rules applied to the event title and description. The badge works without a trained classifier. It looks for explicit organizer wording such as “complimentary refreshments” and rejects negations, purchase language and dietary terms such as “gluten-free food.” The displayed badge works independently of the ranker. The ranker receives a separate food flag from the event feed, currently populated by the phrase “free food.” The live food flag lowers the fitted score with other inputs held equal. All six flagged training events lacked explicit judgments and unjudged pairs were coded negative. A five-fold development recheck across profiles gave mean nDCG@10 of 0.408 with the full model, 0.398 without the food feature, and 0.063 sorted by time. Folds share events, labels came from AI, and these scores do not validate the food penalty for real students or new events. The Free Food filter uses organizer text independently of ranking.

## Campus data

Dine On Campus publishes dining and Library Café hours. Live dining counts come from the public Safe Space displays for SoVi and Social 704. Dining and Library Café hours open at the official source. The SoVi and Social 704 menu buttons show the in-app menu when the provider responds. When the menu request fails, the app offers retry and links to the official hall page. Atkins Library building hours come from Atkins. Residence hall pins use the official [campus housing layer](https://maps.charlotte.edu/prodgis/3). Public building calendars are available from the Map calendar directory and matching pins, including the Student Union and Cone. The Atkins card shows the building headcount from the [Atkins occupancy feed](https://atkinsapi.charlotte.edu/occupancy/get/). The app refreshes the reading every minute while visible and uses the provider’s open/closed flag. Bus positions and predictions come from Passio, and parking availability comes from UNC Charlotte. The app distinguishes reported data and links to provider pages.

## Run locally

Use Node 22.12+ for the frontend. The Python API requires Python 3.12 and the pinned dependencies.

```sh
cd frontend
npm ci
npm run dev
```

See [development and deployment](docs/development.md) for environment variable names, Supabase setup and API checks. The [Postman collection](postman_collection.json) exercises the deployed API. The [latest Newman run](evidence/ninerday-postman-run.json) passed all 15 assertions. [D5 deployed parity results](evidence/d5-deployed-verification.json) document the three ranking replays.

## AI use

The December 2026 visual redesign (theme, logo and layout fixes) was made with help from Claude Code, an AI coding assistant. The changes are in [pull request #1](https://github.com/n-a-testing/ninerday/pull/1).

DTSC 3602, Group 13.

