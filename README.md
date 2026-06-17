# BigQuery Release Notes Dashboard

A premium, modern, and highly aesthetic web application built with **Python Flask** and **Vanilla HTML, CSS, and JavaScript**. It fetches the official BigQuery Release Notes feed, structures the updates for easy browsing and searching, and lets you compose and draft customized tweets about individual updates using X (Twitter) Web Intents.

## Features

1. **Clean Structured Timeline**: Rather than showing raw feeds, the dashboard breaks down updates into individual cards categorized by type (**Features**, **Changes**, **Issues & Fixes**, **Deprecated**) and presents them chronologically on an interactive timeline.
2. **Instant Search & Highlighting**: A lightning-fast client-side search matches your keywords against release dates, titles, and descriptions, highlighting matches in real-time.
3. **Category Filtering**: Quickly filter updates using interactive category chips.
4. **Smart Cache System**: Implements server-side in-memory caching to avoid hitting the Google Cloud feed server on every load, while offering a force-refresh capability via a dedicated button with a loading spinner.
5. **Simulated Twitter Composer**: 
   - Displays a character counter following Twitter’s precise character limits (accounting for the `t.co` URL wrapper rule where any URL counts as exactly 23 characters).
   - Generates a custom draft including hashtags and links.
   - Shows a live, high-fidelity mock Twitter post preview with user handles and a simulated link card.
   - Integrates with the official Twitter Web Intent API to post the update seamlessly.

## Project Structure

```text
├── app.py                  # Flask Web Server & API handler
├── requirements.txt        # Python dependencies
├── templates/
│   └── index.html          # Main HTML structure, layout, & modal templates
└── static/
    ├── css/
    │   └── style.css       # Custom styles, glassmorphism design, and animations
    └── js/
        └── main.js         # Fetch logic, search, category filters, and modal handling
```

## How to Run

1. **Clone or Navigate to the Directory**:
   Ensure you are in the project folder `C:\Users\HP\agy-cli-projects`.

2. **Install Dependencies**:
   Install the required Python packages using `pip`:
   ```bash
   pip install -r requirements.txt
   ```

3. **Run the Flask App**:
   Start the local development server:
   ```bash
   python app.py
   ```
   *By default, the server runs on `http://localhost:5000`.*

4. **Access the Web App**:
   Open your browser and navigate to [http://localhost:5000](http://localhost:5000).

## Technical Highlights

- **Twitter URL Character Counting**: Twitter shortens any web link using their `t.co` shortener, counting it as exactly 23 characters. The frontend JavaScript in [main.js](file:///C:/Users/HP/agy-cli-projects/static/js/main.js) uses regex to identify URLs in your draft and applies this rule, giving a precise remaining character count.
- **Glassmorphic UI Elements**: Built with modern CSS custom variables, backdrop filters, custom radial gradient glow orbs, and transition animations for premium UX.
