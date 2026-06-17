import logging
import re
import time
import xml.etree.ElementTree as ET
from datetime import datetime
import requests
from flask import Flask, jsonify, render_template, request

# Setup logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

app = Flask(__name__)

# Cache configuration
FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
CACHE_EXPIRY_SECONDS = 3600  # Cache for 1 hour by default
feed_cache = {
    "data": None,
    "last_fetched": 0
}

def clean_html_to_text(html_content):
    """
    Cleans HTML content to plain text for drafting tweets.
    """
    # Remove HTML tags
    text = re.sub(r'<[^>]+>', '', html_content)
    # Decode common HTML entities
    text = (text.replace('&nbsp;', ' ')
                .replace('&amp;', '&')
                .replace('&lt;', '<')
                .replace('&gt;', '>')
                .replace('&quot;', '"')
                .replace('&#39;', "'"))
    # Normalize whitespaces
    text = ' '.join(text.split())
    return text

def parse_feed():
    """
    Fetches the feed from Google and parses it into a clean structured list of updates.
    """
    logger.info("Fetching and parsing fresh release notes from Google Cloud Feeds...")
    response = requests.get(FEED_URL, timeout=15)
    if response.status_code != 200:
        raise Exception(f"Failed to fetch feed: HTTP {response.status_code}")
    
    root = ET.fromstring(response.content)
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    entries = root.findall('.//atom:entry', ns)
    
    parsed_notes = []
    
    for entry in entries:
        date_str = entry.find('atom:title', ns).text.strip()
        updated_str = entry.find('atom:updated', ns).text.strip()
        content_el = entry.find('atom:content', ns)
        content_html = content_el.text.strip() if content_el is not None else ""
        
        # Parse individual updates within the daily content by <h3> tags
        pattern = re.compile(r'<h3>(.*?)</h3>(.*?)(?=<h3>|$)', re.DOTALL | re.IGNORECASE)
        matches = pattern.findall(content_html)
        
        entry_notes = []
        for i, (note_type, note_content_html) in enumerate(matches):
            note_type = note_type.strip()
            note_content_html = note_content_html.strip()
            plain_text = clean_html_to_text(note_content_html)
            
            note_type_lower = note_type.lower()
            if "deprecat" in note_type_lower:
                continue
            
            # Categorize the note for styling
            category = "other"
            if "feature" in note_type_lower:
                category = "feature"
            elif "change" in note_type_lower:
                category = "changed"
            elif "issue" in note_type_lower or "bug" in note_type_lower or "fixed" in note_type_lower:
                category = "issue"
            
            # Generate a unique stable ID based on feed entry ID and index
            feed_id = entry.find('atom:id', ns).text
            if not feed_id:
                feed_id = f"tag:google.com,2016:bigquery-release-notes#{date_str.replace(' ', '_')}"
            
            entry_notes.append({
                "id": f"{feed_id}-{i}",
                "type": note_type,
                "category": category,
                "content_html": note_content_html,
                "content_text": plain_text
            })
            
        parsed_notes.append({
            "date": date_str,
            "updated": updated_str,
            "updates": entry_notes
        })
        
    return parsed_notes

def get_notes(force_refresh=False):
    """
    Retrieves release notes, utilizing the cache if valid.
    """
    now = time.time()
    
    # Check if cache is still valid
    if (not force_refresh and 
        feed_cache["data"] is not None and 
        (now - feed_cache["last_fetched"]) < CACHE_EXPIRY_SECONDS):
        logger.info("Serving release notes from memory cache.")
        return feed_cache["data"], feed_cache["last_fetched"]
    
    try:
        data = parse_feed()
        feed_cache["data"] = data
        feed_cache["last_fetched"] = now
        return data, now
    except Exception as e:
        logger.error(f"Error fetching/parsing feed: {e}")
        # Return stale cache if available rather than failing completely
        if feed_cache["data"] is not None:
            logger.warning("Returning stale cache due to fetch error.")
            return feed_cache["data"], feed_cache["last_fetched"]
        raise

@app.route('/')
def index():
    """Renders the dashboard page."""
    return render_template('index.html')

@app.route('/api/releases', methods=['GET'])
def get_releases_api():
    """API endpoint to get the release notes."""
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    try:
        notes, last_fetched = get_notes(force_refresh=force_refresh)
        return jsonify({
            "success": True,
            "last_fetched": datetime.fromtimestamp(last_fetched).isoformat(),
            "notes": notes
        })
    except Exception as e:
        logger.error(f"API Error: {e}")
        return jsonify({
            "success": False,
            "error": str(e)
        }), 500

if __name__ == '__main__':
    # Start the server on port 5000
    app.run(debug=True, host='0.0.0.0', port=5000)
