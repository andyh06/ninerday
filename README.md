# NinerDay

An unofficial UNC Charlotte student companion for campus events, dining, transit, and class planning.

[Open NinerDay](https://ninerday.vercel.app/) · [API docs](https://n-a-testing--charlotte-events-d4-api.us-east.modal.run/docs) · [D5 submission](https://github.com/n-a-testing/ninerday/tree/d5-ninerday-final.1)

| Tab | What you can do |
| --- | --- |
| **Today** | See dining and library information alongside your agenda and pinned commute. Tap **Find an event with AI** to open personalized discovery. |
| **Events** | Browse by date, get recommendations, or swipe to save an event. |
| **Dining** | See live counts and open official hours for SoVi and Social 704. Check menus when the provider responds. |
| **Map** | Find a residence hall, parking deck, or bus stop. Selecting a stop shows arrivals. |
| **Schedule** | Add recurring classes and open building directions. |

## How event recommendations work

The Events tab pulls current listings from UNC Charlotte Campus Events and Niner Engage. **For you** uses a fitted logistic regression model that considers interests, free-text preferences, and saved events. **By date** shows listings chronologically. The ranked view can use the Supabase Edge scorer when Modal is slow or unavailable. The Vercel request gives Modal 2.2 seconds after calendar data arrives. Scoring orders listings by likely relevance.

The **Free food** badge comes from a set of text rules applied to the event title and description. The badge works without a trained classifier. It looks for explicit organizer wording such as “complimentary refreshments” and rejects negations, purchase language and dietary terms such as “gluten-free food.” The displayed badge works independently of the ranker. The ranker receives a separate food flag from the event feed, currently populated by the phrase “free food.” In the current fitted model that flag lowers the score with other inputs held equal. Training used AI-assigned relevance judgments.

## Campus data

Dine On Campus publishes dining and Library Café hours. Live dining counts come from the public Safe Space displays for SoVi and Social 704. Dine On Campus blocked the server request for hours during verification, so dining and Library Café hours open at the official source. Atkins Library building hours come from Atkins. Residence hall pins use the official [campus housing layer](https://maps.charlotte.edu/prodgis/3). The Atkins card and map pin link to its public 25Live building calendar. The Atkins card shows the building headcount from the [Atkins occupancy feed](https://atkinsapi.charlotte.edu/occupancy/get/). The app refreshes the reading every minute while visible and uses the provider’s open/closed flag. Bus positions and predictions come from Passio, and parking availability comes from UNC Charlotte. The app distinguishes reported data and links to provider pages.

## Run locally

Use Node 22.12+ for the frontend. The Python API requires Python 3.12 and the pinned dependencies.

```sh
cd frontend
npm ci
npm run dev
```

See [development and deployment](docs/development.md) for environment variable names, Supabase setup and API checks. The [Postman collection](postman_collection.json) exercises the deployed API. [D5 deployed parity results](evidence/d5-deployed-verification.json) document the three ranking replays.

DTSC 3602, Group 13.
