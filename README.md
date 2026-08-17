# Gym Tracker — AI Coach

An agentic AI gym coach. Built with FastAPI, [PhiData](https://github.com/phidatahq/phidata), and [Groq](https://groq.com), it builds a workout plan, gives set-by-set coaching that adapts to your performance, and wraps up with a session summary.

## Features

- **Session plans** — pick a template (push/pull/legs/upper/lower) or let the coach choose based on your goals and equipment
- **Real-time coaching** — log a set (weight, reps, RPE) and get feedback on weight/rep adjustments and a form cue for the next one
- **Session summary** — volume overview, highlights, and a recovery suggestion when you finish
- **Single-page UI** — profile form, template picker, exercise dropdown, and live coaching feed, no build step required

## Setup

1. Create a virtual environment and install dependencies:

   ```bash
   python3 -m venv venv
   source venv/bin/activate
   pip install -r requirements.txt
   ```

   `httpx` is pinned to `0.27.2` — newer versions drop the `proxies` kwarg that `groq==0.12.0` still passes. Don't let it upgrade past 0.27.x.

2. Copy `.env.example` to `.env` and add your [Groq API key](https://console.groq.com):

   ```bash
   cp .env.example .env
   ```

3. Run the server:

   ```bash
   python api.py
   ```

   The app serves on [http://localhost:3000](http://localhost:3000).

## API

| Method | Path                     | Description                              |
| ------ | ------------------------ | ----------------------------------------- |
| GET    | `/api/templates`         | List available workout templates          |
| GET    | `/api/exercises`         | List the exercise library                 |
| POST   | `/api/session/start`     | Start a session, get the coach's plan      |
| POST   | `/api/session/log-set`   | Log a set, get coaching feedback           |
| POST   | `/api/session/finish`    | End the session, get a summary             |
| GET    | `/`                      | Serve the UI                               |

## Project structure

```
api.py         FastAPI app and route handlers
coach.py        Coach agent (PhiData + Groq) and prompt logic
exercises.py    Exercise library and workout templates
index.html      Single-page UI
```

## Notes

- Sessions are stored in memory (`sessions` dict in `api.py`) — restarting the server clears them. Swap in a database before deploying.
- The coach model is configured in `coach.py` (`create_coach_agent`). If Groq deprecates a model, check `https://api.groq.com/openai/v1/models` for current options.
